import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { canManagePaymentRegion, listPaymentMethods, savePaymentMethod, deletePaymentMethod, validatePaymentDraft } from './server/paymentMethods.ts';
import type { RegionCode } from './src/types/store.ts';
import { createServer as createViteServer } from 'vite';
import { INITIAL_COUPONS, INITIAL_PAYMENT_CONFIGS, INITIAL_PRODUCTS, SERVER_INFO } from './src/data/catalog.ts';
import { convertInrToRegional, getEffectiveInr } from './src/types/store.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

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
  if (username.length >= 3 && password.length >= 12) {
    return { username, password };
  }
  return null;
}

// Report configuration state at startup without exposing credentials.
function logAdminConfigStatus(): void {
  const username = (process.env.ADMIN_PANEL_USERNAME || '').trim().toLowerCase();
  const password = process.env.ADMIN_PANEL_PASSWORD || '';
  const usernameState = !username ? 'missing or empty' : username.length < 3 ? 'too short (min 3)' : 'configured';
  const passwordState = !password ? 'missing or empty' : password.length < 12 ? 'too short (min 12)' : 'configured';
  console.info(`[NK STORE admin config] ADMIN_PANEL_USERNAME: ${usernameState}; ADMIN_PANEL_PASSWORD: ${passwordState}`);
}
logAdminConfigStatus();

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
  password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
});

const createStaffSchema = z.object({
  username: staffUsernameSchema,
  displayName: z.string().trim().min(2).max(60),
  password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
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
  const setupRequired = false;
  res.json({ setupRequired, envConfigured });
});

app.post('/api/admin/setup', rateLimit(5), (_req, res) => {
  return res.status(403).json({ error: 'First owner must be configured securely in server environment variables.' });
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
    deliveryMode: 'disabled',
    pkrExchangeRate: getPkrExchangeRate(),
  });
});

// Regional methods: public view only enabled methods; all writes authenticate server-side.
function parseRegion(value: string): RegionCode | null {
  return value === 'IN' || value === 'PK' ? value : null;
}
function regionalAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const region = parseRegion(req.params.region);
  const session = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession;
  if (!region) return res.status(400).json({ error: 'Invalid region.' });
  if (!canManagePaymentRegion(session.staff.role, region)) return res.status(403).json({ error: 'Regional access denied.' });
  next();
}
const paymentIdSchema = z.string().uuid();
app.get('/api/payment-config/:region', (req, res) => {
  const region = parseRegion(req.params.region);
  if (!region) return res.status(400).json({ error: 'Invalid region.' });
  return res.json({ region, currency: region === 'IN' ? 'INR' : 'PKR',
    label: region === 'IN' ? 'India (INR)' : 'Pakistan (PKR)',
    exchangeRate: region === 'IN' ? 1 : getPkrExchangeRate(),
    instructions: 'Development preview only. Do not send payment.', referenceRequirement: 'Payments disabled.' });
});
app.get('/api/payment-methods/:region', rateLimit(60), async (req, res) => {
  const region = parseRegion(req.params.region);
  if (!region) return res.status(400).json({ error: 'Invalid region.' });
  res.setHeader('Cache-Control', 'no-store');
  try { return res.json({ checkoutEnabled: false, methods: await listPaymentMethods(region, false) }); }
  catch { return res.status(503).json({ error: 'Payment database unavailable; checkout remains disabled.' }); }
});
app.get('/api/admin/payment-methods/:region', requireAdminAuth, regionalAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try { return res.json({ methods: await listPaymentMethods(req.params.region as RegionCode, true) }); }
  catch { return res.status(503).json({ error: 'Payment database unavailable. Configure DATABASE_URL.' }); }
});
app.post('/api/admin/payment-methods/:region', rateLimit(20), requireAdminAuth, regionalAdmin, async (req, res) => {
  const region = req.params.region as RegionCode;
  const actor = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession.staff;
  try { validatePaymentDraft(region, req.body); }
  catch (err) { return res.status(400).json({ error: (err as Error).message }); }
  try { return res.status(201).json(await savePaymentMethod(region, crypto.randomUUID(), req.body, actor.id, true)); }
  catch { return res.status(503).json({ error: 'Unable to save method; check database or method limit.' }); }
});
app.put('/api/admin/payment-methods/:region/:id', rateLimit(20), requireAdminAuth, regionalAdmin, async (req, res) => {
  const region = req.params.region as RegionCode;
  if (!paymentIdSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid method ID.' });
  const actor = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession.staff;
  try { validatePaymentDraft(region, req.body); }
  catch (err) { return res.status(400).json({ error: (err as Error).message }); }
  try { return res.json(await savePaymentMethod(region, req.params.id, req.body, actor.id, false)); }
  catch { return res.status(503).json({ error: 'Unable to update method.' }); }
});
app.delete('/api/admin/payment-methods/:region/:id', rateLimit(20), requireAdminAuth, regionalAdmin, async (req, res) => {
  if (!paymentIdSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid method ID.' });
  const actor = (req as express.Request & { adminSession: { staff: SafeStaffRecord } }).adminSession.staff;
  try { await deletePaymentMethod(req.params.region as RegionCode, req.params.id, actor.id); return res.status(204).end(); }
  catch { return res.status(503).json({ error: 'Unable to delete method.' }); }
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

app.post('/api/uploads/payment-proof', (_req, res) => res.status(503).json({ error: 'Legacy uploads are disabled pending private file storage.' }));
app.get('/api/uploads/payment-proof/:filename', (_req, res) => res.status(404).end());

app.get('/api/delivery/status', (_req, res) => {
  return res.json({ configured: false, deliveryMode: 'disabled', message: 'Delivery is disabled in this development milestone.' });
});

app.post('/api/delivery/dispatch', requireAdminAuth, (_req, res) => {
  return res.status(503).json({ error: 'Delivery disabled until trusted order validation and persistent job processing are implemented.' });
});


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
