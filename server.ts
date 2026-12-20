import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { INITIAL_COUPONS, INITIAL_PAYMENT_CONFIGS, INITIAL_PRODUCTS, SERVER_INFO } from './src/data/catalog.ts';
import { convertInrToRegional, getEffectiveInr } from './src/types/store.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PROOF_UPLOAD_DIR = path.resolve('/tmp', 'nk-store-proofs');

if (!fs.existsSync(PROOF_UPLOAD_DIR)) {
  fs.mkdirSync(PROOF_UPLOAD_DIR, { recursive: true });
}

app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Simple in-memory rate limiter per IP for write endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin: number): express.RequestHandler {
  return (req, res, next) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const entry = rateBucket.get(key);
    if (!entry || now > entry.resetAt) {
      rateBucket.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (entry.count >= maxPerMin) {
      return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
    }
    entry.count += 1;
    next();
  };
}

// Security headers (avoid X-Frame-Options because preview runs inside AI Studio iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Idempotency memory ledger to guard duplicate webhook dispatches within process lifetime
const dispatchedKeys = new Map<string, { status: string; timestamp: string; message: string }>();

function getPkrExchangeRate(): number {
  const parsed = Number(process.env.PKR_EXCHANGE_RATE || INITIAL_PAYMENT_CONFIGS.PK.exchangeRate);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : 3.35;
}

// ---------- API Routes ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'nk-store', time: new Date().toISOString() });
});

// ---------- Admin Panel Authentication & Staff Access Management ----------

type StaffRole = 'super_admin' | 'india_owner' | 'pakistan_owner';

interface StaffRecord {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  passwordSalt: string;
  passwordHash: string;
  tokenVersion: number;
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
}

interface SafeStaffRecord {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
  isEnvAccount?: boolean;
}

interface AdminTokenPayload {
  sub: string;
  username: string;
  displayName: string;
  role: StaffRole;
  ver: number;
  jti: string;
  iat: number;
  exp: number;
}

const ADMIN_DATA_DIR = path.resolve(process.cwd(), '.data');
const ADMIN_STAFF_FILE = path.resolve(ADMIN_DATA_DIR, 'admin-staff.json');
const ADMIN_SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN_TTL_SEC = 8 * 60 * 60;
const revokedJtis = new Set<string>();
let staffWriteBusy = false;

function ensureAdminDataDir(): void {
  if (!fs.existsSync(ADMIN_DATA_DIR)) {
    fs.mkdirSync(ADMIN_DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readStaffRecords(): StaffRecord[] {
  try {
    if (!ADMIN_STAFF_FILE.startsWith(ADMIN_DATA_DIR + path.sep)) return [];
    if (!fs.existsSync(ADMIN_STAFF_FILE)) return [];
    const raw = fs.readFileSync(ADMIN_STAFF_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is StaffRecord =>
        r &&
        typeof r.id === 'string' &&
        typeof r.username === 'string' &&
        typeof r.passwordHash === 'string' &&
        typeof r.passwordSalt === 'string' &&
        (r.role === 'super_admin' || r.role === 'india_owner' || r.role === 'pakistan_owner')
    );
  } catch {
    return [];
  }
}

function writeStaffRecords(records: StaffRecord[]): void {
  ensureAdminDataDir();
  if (!ADMIN_STAFF_FILE.startsWith(ADMIN_DATA_DIR + path.sep)) {
    throw new Error('Invalid staff store path.');
  }
  const tmpFile = path.resolve(ADMIN_DATA_DIR, `admin-staff.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), { mode: 0o600 });
  fs.renameSync(tmpFile, ADMIN_STAFF_FILE);
}

function toSafeStaff(r: StaffRecord): SafeStaffRecord {
  return {
    id: r.id,
    username: r.username,
    displayName: r.displayName,
    role: r.role,
    active: r.active,
    createdAt: r.createdAt,
    createdBy: r.createdBy,
    lastLoginAt: r.lastLoginAt,
  };
}

function getEnvAdminCreds(): { username: string; password: string } | null {
  const username = (process.env.ADMIN_PANEL_USERNAME || '').trim().toLowerCase();
  const password = process.env.ADMIN_PANEL_PASSWORD || '';
  if (username.length >= 3 && password.length >= 1) {
    return { username, password };
  }
  return null;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signAdminToken(payload: AdminTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function issueSessionForStaff(staff: SafeStaffRecord, ver: number): { token: string; expiresAt: string } {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ADMIN_TOKEN_TTL_SEC;
  const payload: AdminTokenPayload = {
    sub: staff.id,
    username: staff.username,
    displayName: staff.displayName,
    role: staff.role,
    ver,
    jti: crypto.randomUUID(),
    iat: now,
    exp,
  };
  return { token: signAdminToken(payload), expiresAt: new Date(exp * 1000).toISOString() };
}

function verifyAdminBearer(req: express.Request): { payload: AdminTokenPayload; staff: SafeStaffRecord } | null {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  let payload: AdminTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (!payload || typeof payload.exp !== 'number' || payload.exp <= now) return null;
  if (revokedJtis.has(payload.jti)) return null;

  if (payload.sub === 'env-super-admin') {
    const envCreds = getEnvAdminCreds();
    if (!envCreds || envCreds.username !== payload.username) return null;
    return {
      payload,
      staff: {
        id: 'env-super-admin',
        username: envCreds.username,
        displayName: 'Primary Super Admin',
        role: 'super_admin',
        active: true,
        createdAt: new Date(payload.iat * 1000).toISOString(),
        createdBy: 'environment',
        isEnvAccount: true,
      },
    };
  }

  const record = readStaffRecords().find((r) => r.id === payload.sub);
  if (!record || !record.active || record.tokenVersion !== payload.ver) return null;
  return { payload, staff: toSafeStaff(record) };
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const session = verifyAdminBearer(req);
  if (!session) {
    res.status(401).json({ error: 'Admin login required.' });
    return;
  }
  (req as express.Request & { adminSession?: { payload: AdminTokenPayload; staff: SafeStaffRecord } }).adminSession =
    session;
  next();
}

function requireSuperAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const session = (
    req as express.Request & { adminSession?: { payload: AdminTokenPayload; staff: SafeStaffRecord } }
  ).adminSession;
  if (!session || session.staff.role !== 'super_admin') {
    res.status(403).json({ error: 'Super Admin access required.' });
    return;
  }
  next();
}

function countActiveSuperAdmins(records: StaffRecord[]): number {
  return records.filter((r) => r.active && r.role === 'super_admin').length + (getEnvAdminCreds() ? 1 : 0);
}

const staffUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,32}$/, 'Username must be 3–32 characters (letters, numbers, ., _, -).');

const adminLoginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

const adminSetupSchema = z.object({
  username: staffUsernameSchema,
  displayName: z.string().trim().min(2).max(60),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const createStaffSchema = z.object({
  username: staffUsernameSchema,
  displayName: z.string().trim().min(2).max(60),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  role: z.enum(['super_admin', 'india_owner', 'pakistan_owner']),
});

const updateStaffSchema = z.object({
  displayName: z.string().trim().min(2).max(60).optional(),
  role: z.enum(['super_admin', 'india_owner', 'pakistan_owner']).optional(),
  active: z.boolean().optional(),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128).optional(),
});

app.get('/api/admin/status', (_req, res) => {
  const envConfigured = Boolean(getEnvAdminCreds());
  const records = readStaffRecords();
  const setupRequired = !envConfigured && records.length === 0;
  res.json({ setupRequired, envConfigured });
});

app.post('/api/admin/setup', rateLimit(5), (req, res) => {
  if (staffWriteBusy) {
    return res.status(409).json({ error: 'Setup already in progress.' });
  }
  const envCreds = getEnvAdminCreds();
  const existing = readStaffRecords();
  if (envCreds || existing.length > 0) {
    return res.status(409).json({ error: 'Admin access has already been initialized. Please sign in.' });
  }

  const parsed = adminSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup input.' });
  }

  staffWriteBusy = true;
  try {
    const { salt, hash } = hashPassword(parsed.data.password);
    const nowIso = new Date().toISOString();
    const record: StaffRecord = {
      id: `staff-${crypto.randomUUID()}`,
      username: parsed.data.username,
      displayName: parsed.data.displayName,
      role: 'super_admin',
      active: true,
      passwordSalt: salt,
      passwordHash: hash,
      tokenVersion: 1,
      createdAt: nowIso,
      createdBy: 'initial-setup',
      lastLoginAt: nowIso,
    };
    writeStaffRecords([record]);
    const safe = toSafeStaff(record);
    const { token, expiresAt } = issueSessionForStaff(safe, record.tokenVersion);
    return res.status(201).json({ token, expiresAt, staff: safe });
  } finally {
    staffWriteBusy = false;
  }
});

app.post('/api/admin/login', rateLimit(10), (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter both username and password.' });
  }
  const inputUser = parsed.data.username.toLowerCase();
  const inputPass = parsed.data.password;

  // Check optional environment override first
  const envCreds = getEnvAdminCreds();
  if (envCreds) {
    const userOk = timingSafeStringEqual(inputUser, envCreds.username);
    const passOk = timingSafeStringEqual(inputPass, envCreds.password);
    if (userOk && passOk) {
      const safe: SafeStaffRecord = {
        id: 'env-super-admin',
        username: envCreds.username,
        displayName: 'Primary Super Admin',
        role: 'super_admin',
        active: true,
        createdAt: new Date().toISOString(),
        createdBy: 'environment',
        lastLoginAt: new Date().toISOString(),
        isEnvAccount: true,
      };
      const { token, expiresAt } = issueSessionForStaff(safe, 1);
      return res.json({ token, expiresAt, staff: safe });
    }
  }

  const records = readStaffRecords();
  const idx = records.findIndex((r) => r.username === inputUser);
  if (idx === -1) {
    // Perform dummy scrypt work to keep response timing consistent
    hashPassword(inputPass);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  const target = records[idx];
  const valid = verifyPassword(inputPass, target.passwordSalt, target.passwordHash);
  if (!valid || !target.active) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  records[idx] = { ...target, lastLoginAt: new Date().toISOString() };
  writeStaffRecords(records);
  const safe = toSafeStaff(records[idx]);
  const { token, expiresAt } = issueSessionForStaff(safe, target.tokenVersion);
  return res.json({ token, expiresAt, staff: safe });
});

app.get('/api/admin/me', requireAdminAuth, (req, res) => {
  const session = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession;
  res.json({ staff: session.staff });
});

app.post('/api/admin/logout', requireAdminAuth, (req, res) => {
  const session = (req as express.Request & { adminSession: { payload: AdminTokenPayload } }).adminSession;
  revokedJtis.add(session.payload.jti);
  res.json({ ok: true });
});

app.get('/api/admin/staff', requireAdminAuth, requireSuperAdmin, (_req, res) => {
  const envCreds = getEnvAdminCreds();
  const list: SafeStaffRecord[] = readStaffRecords().map(toSafeStaff);
  if (envCreds) {
    list.unshift({
      id: 'env-super-admin',
      username: envCreds.username,
      displayName: 'Primary Super Admin (Env)',
      role: 'super_admin',
      active: true,
      createdAt: '',
      createdBy: 'environment',
      isEnvAccount: true,
    });
  }
  res.json({ staff: list });
});

app.post('/api/admin/staff', rateLimit(20), requireAdminAuth, requireSuperAdmin, (req, res) => {
  const session = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession;
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff details.' });
  }
  const envCreds = getEnvAdminCreds();
  const records = readStaffRecords();
  if (
    (envCreds && envCreds.username === parsed.data.username) ||
    records.some((r) => r.username === parsed.data.username)
  ) {
    return res.status(409).json({ error: 'That username is already in use.' });
  }
  const { salt, hash } = hashPassword(parsed.data.password);
  const record: StaffRecord = {
    id: `staff-${crypto.randomUUID()}`,
    username: parsed.data.username,
    displayName: parsed.data.displayName,
    role: parsed.data.role,
    active: true,
    passwordSalt: salt,
    passwordHash: hash,
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
    createdBy: session.staff.username,
  };
  writeStaffRecords([...records, record]);
  return res.status(201).json({ staff: toSafeStaff(record) });
});

app.patch('/api/admin/staff/:id', rateLimit(20), requireAdminAuth, requireSuperAdmin, (req, res) => {
  const targetId = req.params.id;
  if (targetId === 'env-super-admin') {
    return res.status(400).json({ error: 'Environment-configured admin must be updated in server Secrets.' });
  }
  const parsed = updateStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
  }
  const records = readStaffRecords();
  const idx = records.findIndex((r) => r.id === targetId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Staff access account not found.' });
  }
  const current = records[idx];
  const nextRole = parsed.data.role ?? current.role;
  const nextActive = parsed.data.active ?? current.active;

  if (
    current.active &&
    current.role === 'super_admin' &&
    (!nextActive || nextRole !== 'super_admin') &&
    countActiveSuperAdmins(records) <= 1
  ) {
    return res.status(400).json({ error: 'Cannot remove or disable the last active Super Admin.' });
  }

  let nextSalt = current.passwordSalt;
  let nextHash = current.passwordHash;
  let nextVer = current.tokenVersion;

  if (parsed.data.newPassword) {
    const hashed = hashPassword(parsed.data.newPassword);
    nextSalt = hashed.salt;
    nextHash = hashed.hash;
    nextVer += 1;
  } else if (nextActive !== current.active && !nextActive) {
    nextVer += 1;
  } else if (nextRole !== current.role) {
    nextVer += 1;
  }

  const updated: StaffRecord = {
    ...current,
    displayName: parsed.data.displayName ?? current.displayName,
    role: nextRole,
    active: nextActive,
    passwordSalt: nextSalt,
    passwordHash: nextHash,
    tokenVersion: nextVer,
  };
  records[idx] = updated;
  writeStaffRecords(records);
  return res.json({ staff: toSafeStaff(updated) });
});

app.delete('/api/admin/staff/:id', rateLimit(20), requireAdminAuth, requireSuperAdmin, (req, res) => {
  const session = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession;
  const targetId = req.params.id;
  if (targetId === 'env-super-admin') {
    return res.status(400).json({ error: 'Environment-configured admin cannot be deleted here.' });
  }
  if (targetId === session.staff.id) {
    return res.status(400).json({ error: 'You cannot delete the account you are currently logged in with.' });
  }
  const records = readStaffRecords();
  const target = records.find((r) => r.id === targetId);
  if (!target) {
    return res.status(404).json({ error: 'Staff access account not found.' });
  }
  if (target.active && target.role === 'super_admin' && countActiveSuperAdmins(records) <= 1) {
    return res.status(400).json({ error: 'Cannot delete the last active Super Admin.' });
  }
  writeStaffRecords(records.filter((r) => r.id !== targetId));
  return res.json({ ok: true });
});

app.get('/api/server-info', (_req, res) => {
  res.json({
    name: SERVER_INFO.name,
    address: process.env.MC_SERVER_HOST || SERVER_INFO.address,
    port: process.env.MC_SERVER_PORT || SERVER_INFO.port,
    platforms: SERVER_INFO.platforms,
    regions: SERVER_INFO.regions,
    deliveryMode: process.env.MC_DELIVERY_WEBHOOK_URL && process.env.MC_DELIVERY_API_SECRET ? 'webhook' : 'queued',
    pkrExchangeRate: getPkrExchangeRate(),
  });
});

// Public non-secret regional checkout instructions (reads server env first, falls back to safe placeholders)
app.get('/api/payment-config/:region', (req, res) => {
  const region = req.params.region;
  if (region !== 'IN' && region !== 'PK') {
    return res.status(400).json({ error: 'Invalid region. Expected IN or PK.' });
  }

  if (region === 'IN') {
    const upi = (process.env.INDIA_UPI_ID || '').trim();
    const qrUrl = (process.env.INDIA_QR_IMAGE_URL || '').trim();
    return res.json({
      region: 'IN',
      label: 'India (INR)',
      currency: 'INR',
      exchangeRate: 1,
      accountTitle: process.env.INDIA_MERCHANT_NAME || INITIAL_PAYMENT_CONFIGS.IN.accountTitle,
      paymentHandle: upi || INITIAL_PAYMENT_CONFIGS.IN.paymentHandle,
      qrImageUrl: qrUrl,
      instructions: process.env.INDIA_PAYMENT_INSTRUCTIONS || INITIAL_PAYMENT_CONFIGS.IN.instructions,
      referenceRequirement: INITIAL_PAYMENT_CONFIGS.IN.referenceRequirement,
      configured: Boolean(upi || qrUrl),
    });
  }

  const acct = (process.env.PAKISTAN_ACCOUNT_NUMBER || '').trim();
  const bank = (process.env.PAKISTAN_BANK_NAME || '').trim();
  const qrUrl = (process.env.PAKISTAN_QR_IMAGE_URL || '').trim();
  return res.json({
    region: 'PK',
    label: 'Pakistan (PKR)',
    currency: 'PKR',
    exchangeRate: getPkrExchangeRate(),
    accountTitle: process.env.PAKISTAN_ACCOUNT_TITLE || INITIAL_PAYMENT_CONFIGS.PK.accountTitle,
    paymentHandle: acct ? `${bank ? `${bank} — ` : ''}${acct}` : INITIAL_PAYMENT_CONFIGS.PK.paymentHandle,
    qrImageUrl: qrUrl,
    instructions: process.env.PAKISTAN_PAYMENT_INSTRUCTIONS || INITIAL_PAYMENT_CONFIGS.PK.instructions,
    referenceRequirement: INITIAL_PAYMENT_CONFIGS.PK.referenceRequirement,
    configured: Boolean(acct || qrUrl),
  });
});

// Authoritative server-side price & coupon validation helper
const pricingSchema = z.object({
  region: z.enum(['IN', 'PK']),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(80),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1)
    .max(25),
  couponCode: z.string().max(32).optional(),
  catalogOverrides: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        priceInr: z.number().min(0).max(1_000_000),
        discountPercent: z.number().min(0).max(95).optional(),
        active: z.boolean(),
        category: z.enum(['ranks', 'kits', 'keys', 'shards', 'coins', 'money']),
      })
    )
    .optional(),
});

app.post('/api/pricing/quote', rateLimit(60), (req, res) => {
  const parsed = pricingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid pricing payload.', details: parsed.error.flatten() });
  }

  const { region, items, couponCode } = parsed.data;
  const catalogMap = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p]));
  let subtotalInr = 0;

  for (const item of items) {
    const product = catalogMap.get(item.productId);
    if (!product || !product.active) {
      return res.status(400).json({ error: `Product unavailable: ${item.productId}` });
    }
    subtotalInr += getEffectiveInr(product.priceInr, product.discountPercent) * item.quantity;
  }

  let discountInr = 0;
  let appliedCoupon: string | undefined;

  if (couponCode && couponCode.trim()) {
    const normalized = couponCode.trim().toUpperCase();
    const match = INITIAL_COUPONS.find((c) => c.code === normalized && c.active);
    if (match) {
      const regionOk = match.regionRestriction === 'ALL' || match.regionRestriction === region;
      const minOk = subtotalInr >= (match.minOrderInr || 0);
      if (regionOk && minOk) {
        discountInr =
          match.discountType === 'percent'
            ? Math.round((subtotalInr * match.discountValue) / 100)
            : Math.round(match.discountValue);
        discountInr = Math.min(subtotalInr, Math.max(0, discountInr));
        appliedCoupon = match.code;
      }
    }
  }

  const finalInr = Math.max(0, subtotalInr - discountInr);
  const pkrRate = getPkrExchangeRate();
  const finalRegional = convertInrToRegional(finalInr, region, pkrRate);

  return res.json({
    region,
    currency: region === 'PK' ? 'PKR' : 'INR',
    pkrRate,
    subtotalInr,
    discountInr,
    finalInr,
    finalRegional,
    couponCode: appliedCoupon || '',
  });
});

// Secure payment proof upload (PNG/JPEG/WEBP, max 2MB, UUID filename, path-confined)
const proofSchema = z.object({
  dataUrl: z.string().min(30).max(3_200_000),
});

function detectImageExtension(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: '.png', mime: 'image/png' };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

app.post('/api/uploads/payment-proof', rateLimit(20), (req, res) => {
  const parsed = proofSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid image payload.' });
  }

  const match = parsed.data.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Only PNG, JPEG, or WEBP proof images are allowed.' });
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'Proof image must be 2 MB or smaller.' });
  }

  const detected = detectImageExtension(buffer);
  if (!detected) {
    return res.status(400).json({ error: 'File content does not match a supported image format.' });
  }

  const filename = `proof_${crypto.randomUUID()}${detected.ext}`;
  const targetPath = path.resolve(PROOF_UPLOAD_DIR, filename);
  if (!targetPath.startsWith(PROOF_UPLOAD_DIR + path.sep)) {
    return res.status(400).json({ error: 'Invalid upload destination.' });
  }

  fs.writeFileSync(targetPath, buffer);
  return res.json({ url: `/api/uploads/payment-proof/${filename}`, filename });
});

app.get('/api/uploads/payment-proof/:filename', (req, res) => {
  const safeName = req.params.filename;
  if (!/^proof_[a-f0-9-]+\.(png|jpg|webp)$/i.test(safeName)) {
    return res.status(400).json({ error: 'Invalid filename.' });
  }
  const filePath = path.resolve(PROOF_UPLOAD_DIR, safeName);
  if (!filePath.startsWith(PROOF_UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Proof image not found.' });
  }
  res.sendFile(filePath);
});

// Minecraft Delivery Dispatch (Server-side secret boundary + idempotency + safe placeholders)
const dispatchSchema = z.object({
  idempotencyKey: z.string().min(6).max(160).regex(/^[a-zA-Z0-9_\-:]+$/),
  orderCode: z.string().min(4).max(32),
  playerName: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_. ]+$/),
  category: z.enum(['ranks', 'kits', 'keys', 'shards', 'coins', 'money']),
  productName: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(10000),
  commandTemplate: z.string().min(1).max(300),
});

app.get('/api/delivery/status', (_req, res) => {
  const webhookConfigured = Boolean(process.env.MC_DELIVERY_WEBHOOK_URL && process.env.MC_DELIVERY_API_SECRET);
  const rconConfigured = Boolean(process.env.MC_RCON_HOST && process.env.MC_RCON_PASSWORD);
  res.json({
    host: process.env.MC_SERVER_HOST || 'nksmp.xyz',
    port: process.env.MC_SERVER_PORT || '19149',
    webhookConfigured,
    rconConfigured,
    mode: webhookConfigured ? 'webhook' : 'queued',
    notice: webhookConfigured
      ? 'Authenticated delivery webhook configured via server environment.'
      : 'External Minecraft bridge not yet configured. Verified delivery jobs remain safely queued until MC_DELIVERY_WEBHOOK_URL and MC_DELIVERY_API_SECRET are set.',
  });
});

app.post('/api/delivery/dispatch', rateLimit(30), async (req, res) => {
  if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
    return res.status(403).json({ error: 'Missing required request header.' });
  }

  const parsed = dispatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid delivery dispatch payload.', details: parsed.error.flatten() });
  }

  const { idempotencyKey, orderCode, playerName, category, productName, quantity, commandTemplate } = parsed.data;

  // Guard duplicate deliveries
  const existingRecord = dispatchedKeys.get(idempotencyKey);
  if (existingRecord && existingRecord.status === 'delivered') {
    return res.json({
      status: 'delivered',
      duplicatePrevented: true,
      message: 'Already dispatched under this idempotency key.',
    });
  }

  // Safely render preview command (strip newlines/semicolons from player/product values)
  const cleanPlayer = playerName.replace(/[\r\n;]/g, '').trim();
  const cleanProduct = productName.replace(/[\r\n;]/g, '').trim();
  const renderedCommand = commandTemplate
    .replaceAll('{player}', cleanPlayer)
    .replaceAll('{quantity}', String(quantity))
    .replaceAll('{product}', cleanProduct)
    .replaceAll('{order_id}', orderCode);

  const webhookUrl = (process.env.MC_DELIVERY_WEBHOOK_URL || '').trim();
  const apiSecret = (process.env.MC_DELIVERY_API_SECRET || '').trim();

  if (!webhookUrl || !apiSecret) {
    const result = {
      status: 'queued',
      timestamp: new Date().toISOString(),
      message: 'Held safely in delivery queue: configure MC_DELIVERY_WEBHOOK_URL and MC_DELIVERY_API_SECRET in server environment to enable live Minecraft command execution.',
      commandPreview: renderedCommand,
    };
    dispatchedKeys.set(idempotencyKey, result);
    return res.json(result);
  }

  // Validate webhook scheme against SSRF (allow only https:// external hosts, block loopback/private metadata)
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(webhookUrl);
  } catch {
    return res.status(500).json({ error: 'Configured MC_DELIVERY_WEBHOOK_URL is invalid.' });
  }

  const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254'];
  if (parsedUrl.protocol !== 'https:' || blockedHosts.includes(parsedUrl.hostname)) {
    return res.status(500).json({ error: 'Delivery webhook must use a public HTTPS endpoint.' });
  }

  try {
    const payload = JSON.stringify({
      idempotencyKey,
      orderCode,
      playerName: cleanPlayer,
      category,
      productName: cleanProduct,
      quantity,
      command: renderedCommand,
    });
    const signature = crypto.createHmac('sha256', apiSecret).update(payload).digest('hex');

    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-NK-Signature': signature,
        'Idempotency-Key': idempotencyKey,
      },
      body: payload,
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      return res.status(502).json({
        status: 'failed',
        commandPreview: renderedCommand,
        error: `Minecraft bridge returned HTTP ${upstream.status}. Job kept in queue for retry.`,
      });
    }

    const result = {
      status: 'delivered',
      timestamp: new Date().toISOString(),
      message: 'Delivered via authenticated NK SMP server bridge.',
      commandPreview: renderedCommand,
    };
    dispatchedKeys.set(idempotencyKey, result);
    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      status: 'failed',
      commandPreview: renderedCommand,
      error: err instanceof Error ? err.message : 'Server bridge unreachable. Job remains queued.',
    });
  }
});

// ---------- Vite / Static Serving ----------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found.' });
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NK STORE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NK STORE server:', err);
  process.exit(1);
});
