import { Pool } from 'pg';
import { z } from 'zod';
import type { AdminRole, RegionCode } from '../src/types/store.ts';
import { PAYMENT_KINDS, type RegionalPaymentMethod } from '../src/types/payment.ts';

export function canManagePaymentRegion(role: AdminRole, region: RegionCode): boolean {
  return role === 'super_admin' || (role === 'india_owner' && region === 'IN') ||
    (role === 'pakistan_owner' && region === 'PK');
}

const text = (max: number) => z.string().trim().max(max);
export const paymentDraftSchema = z.object({
  kind: z.enum(['upi', 'qr', 'bank', 'easypaisa', 'jazzcash']),
  label: text(60).min(1), accountTitle: text(100), handle: text(120), bankName: text(100),
  accountNumber: text(64), ifsc: text(11), iban: text(34), branch: text(120),
  qrImage: z.string().max(350_000), instructions: text(1000), enabled: z.boolean(),
}).strict();

export function validQrImage(value: string): boolean {
  if (!value) return true;
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!m) return false;
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length < 12 || bytes.length > 256 * 1024 || bytes.toString('base64') !== m[2]) return false;
  if (m[1] === 'png') return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (m[1] === 'jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}

export function validatePaymentDraft(region: RegionCode, input: unknown) {
  const result = paymentDraftSchema.safeParse(input);
  if (!result.success) throw new Error('Invalid payment method fields.');
  const d = result.data;
  if (!(PAYMENT_KINDS[region] as readonly string[]).includes(d.kind)) throw new Error('Payment method not available in this region.');
  if (!validQrImage(d.qrImage)) throw new Error('QR must be a PNG, JPEG or WebP image, up to 256 KB.');
  // Clear irrelevant fields to avoid accidentally publishing old bank information.
  if (d.kind !== 'bank') { d.bankName = ''; d.accountNumber = ''; d.ifsc = ''; d.iban = ''; d.branch = ''; }
  else { d.handle = ''; if (region === 'IN') d.iban = ''; else d.ifsc = ''; }
  if (d.kind === 'qr') d.handle = '';
  if (d.enabled) {
    if (!d.accountTitle) throw new Error('Enter the account holder name before enabling.');
    if (d.kind === 'qr' && !d.qrImage) throw new Error('Upload a QR image before enabling.');
    if (d.kind === 'bank') {
      if (!d.bankName || !d.accountNumber) throw new Error('Bank name and account number are required.');
      if (region === 'IN' && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(d.ifsc)) throw new Error('Enter a valid IFSC format.');
      if (region === 'PK' && d.iban && !/^PK[0-9]{2}[A-Z0-9]{20}$/i.test(d.iban.replace(/\s/g, ''))) throw new Error('Enter a valid Pakistan IBAN format.');
    } else if (d.kind === 'upi' && !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(d.handle)) {
      throw new Error('Enter a valid UPI ID format.');
    } else if (d.kind !== 'upi' && d.kind !== 'qr' && !d.handle) throw new Error('Enter the wallet/account number.');
  }
  return d;
}

let pool: Pool | undefined;
let initialized: Promise<void> | undefined;
function database() {
  if (!process.env.DATABASE_URL) throw new Error('Payment database is not configured.');
  return pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000 });
}

async function ready() {
  const db = database();
  initialized ??= db.query(`
    CREATE TABLE IF NOT EXISTS nk_payment_methods (
      id uuid PRIMARY KEY, region text NOT NULL CHECK (region IN ('IN','PK')),
      method jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS nk_payment_methods_region_idx ON nk_payment_methods(region);
    CREATE TABLE IF NOT EXISTS nk_payment_audit (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, region text NOT NULL,
      method_id uuid NOT NULL, actor_id text NOT NULL, action text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `).then(() => undefined).catch(err => { initialized = undefined; throw err; });
  await initialized;
  return db;
}

export async function listPaymentMethods(region: RegionCode, includeDisabled: boolean): Promise<RegionalPaymentMethod[]> {
  const db = await ready();
  const result = await db.query(
    "SELECT id, region, method FROM nk_payment_methods WHERE region = $1 AND ($2::boolean OR method->>'enabled' = 'true') ORDER BY updated_at, id",
    [region, includeDisabled],
  );
  return result.rows.map(row => ({ ...row.method, id: row.id, region: row.region }));
}

export async function savePaymentMethod(region: RegionCode, id: string, input: unknown, actorId: string, create: boolean) {
  const method = validatePaymentDraft(region, input);
  const db = await ready();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Serialize region changes to enforce the maximum number of configured methods.
    await client.query('SELECT pg_advisory_xact_lock($1)', [region === 'IN' ? 19491 : 19492]);
    if (create) {
      const count = await client.query('SELECT count(*)::int AS n FROM nk_payment_methods WHERE region=$1', [region]);
      if (count.rows[0].n >= 12) throw new Error('Maximum 12 payment methods per region.');
      await client.query('INSERT INTO nk_payment_methods(id,region,method) VALUES ($1,$2,$3)', [id, region, JSON.stringify(method)]);
    } else {
      const result = await client.query('UPDATE nk_payment_methods SET method=$3,updated_at=now() WHERE id=$1 AND region=$2', [id,region,JSON.stringify(method)]);
      if (!result.rowCount) throw new Error('Payment method not found.');
    }
    await client.query('INSERT INTO nk_payment_audit(region,method_id,actor_id,action) VALUES($1,$2,$3,$4)', [region,id,actorId,create?'created':'updated']);
    await client.query('COMMIT');
    return { ...method, id, region };
  } catch (err) { await client.query('ROLLBACK'); throw err; }
  finally { client.release(); }
}

export async function deletePaymentMethod(region: RegionCode, id: string, actorId: string) {
  const db = await ready();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('DELETE FROM nk_payment_methods WHERE id=$1 AND region=$2', [id,region]);
    if (!result.rowCount) throw new Error('Payment method not found.');
    await client.query('INSERT INTO nk_payment_audit(region,method_id,actor_id,action) VALUES($1,$2,$3,$4)', [region,id,actorId,'deleted']);
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK'); throw err; }
  finally { client.release(); }
}
