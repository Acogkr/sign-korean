import { resolveLearnerLanguage } from '../../../../packages/domain/onboarding';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  SIGN_MODE: 'production' | 'local';
  SIGN_ALLOWED_ORIGINS: string;
  SIGN_DEVELOPER_GOOGLE_SUBJECTS?: string;
  SIGN_KAKAO_REST_API_KEY?: string;
  SIGN_GOOGLE_CLIENT_IDS?: string;
  SIGN_GOOGLE_ANDROID_CLIENT_IDS?: string;
  SIGN_ADMIN_GOOGLE_SUBJECTS?: string;
  SIGN_MEDIA_MAX_BYTES?: string;
  SIGN_MEDIA_MONTHLY_READS?: string;
  SIGN_MEDIA_MONTHLY_WRITES?: string;
}
export type Row = Record<string, any>;
export class Problem extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
export function requireApi(value: unknown, code = 'invalid_input', status = 400): asserts value {
  if (!value) throw new Problem(code, status);
}
export const now = () => Date.now();
export const id = () => crypto.randomUUID();
export const DAY = 86_400_000;
export function clean(value: unknown, max: number, required = false): string {
  requireApi(value == null || typeof value === 'string');
  const result = ((value as string) ?? '').trim();
  requireApi(result.length <= max && (!required || result.length > 0) && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(result));
  return result;
}
export function object(value: unknown): Row {
  requireApi(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Row;
}
export function integer(value: unknown, max = Number.MAX_SAFE_INTEGER, min = 0): number {
  requireApi(typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}
export function boolean(value: unknown, fallback = false): boolean {
  requireApi(value === undefined || typeof value === 'boolean');
  return value === undefined ? fallback : value as boolean;
}
export function identifier(value: unknown, max = 240): string {
  const result = clean(value, max, true);
  requireApi(!['__proto__', 'prototype', 'constructor'].includes(result));
  return result;
}
export function dateKey(value: unknown): string {
  requireApi(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const date = new Date(value + 'T00:00:00Z');
  requireApi(Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value);
  return value;
}
export async function digest(value: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('');
}
export function secret(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}
export function equalSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let delta = 0;
  for (let i = 0; i < a.length; i++) delta |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return delta === 0;
}
const boolColumns = new Set(['onboarding_complete', 'analytics_consent', 'revoked', 'used', 'accepted', 'rights_confirmed', 'trial', 'resolved', 'demo', 'qualified']);
export function rowView(row: Row): Row {
  const result = { ...row };
  for (const key of Object.keys(result)) {
    if (boolColumns.has(key)) result[key] = result[key] === 1 || result[key] === true;
    if (key === 'menu_items' && typeof result[key] === 'string') result[key] = JSON.parse(result[key]);
  }
  return result;
}
export type Statement = [sql: string, ...args: unknown[]];
export class DB {
  constructor(public env: Env) {}
  statement([sql, ...args]: Statement): D1PreparedStatement {
    return this.env.DB.prepare(sql).bind(...args.map(value => typeof value === 'boolean' ? Number(value) : value === undefined ? null : value));
  }
  async rows(sql: string, ...args: unknown[]): Promise<Row[]> {
    const result = await this.statement([sql, ...args]).all<Row>();
    return result.results.map(rowView);
  }
  async one(sql: string, ...args: unknown[]): Promise<Row> {
    const row = (await this.rows(sql, ...args))[0];
    requireApi(row, 'not_found', 404);
    return row;
  }
  async run(sql: string, ...args: unknown[]): Promise<number> {
    return (await this.statement([sql, ...args]).run()).meta.changes;
  }
  async batch(statements: Statement[]): Promise<D1Result[]> {
    if (!statements.length) return [];
    return this.env.DB.batch(statements.map(statement => this.statement(statement)));
  }
  // A failed guard CHECK rolls back the entire D1 batch, including later writes.
  // Reading a revision before a batch alone is not a transaction or a lock.
  async atomic(predicate: string, args: unknown[], statements: Statement[], code = 'revision_conflict', status = 409): Promise<void> {
    const guard = id();
    try {
      await this.batch([
        ['INSERT INTO mutation_guard(id,valid) VALUES(?,COALESCE((' + predicate + '),0))', guard, ...args],
        ...statements,
        ['DELETE FROM mutation_guard WHERE id=?', guard],
      ]);
    } catch (error) {
      if (String(error).includes('CHECK constraint failed')) throw new Problem(code, status);
      throw error;
    }
  }
  async audit(uid: string, action: string, target = ''): Promise<Statement> {
    return ['INSERT INTO audit_event VALUES(?,?,?,?,?)', id(), await digest(uid), action, target, now()];
  }
  async isAdmin(uid: string): Promise<boolean> {
    const row = await this.one('SELECT role FROM app_user WHERE id=?', uid);
    // An admin role can only be seeded in the separate local development entry point.
    if (this.env.SIGN_MODE === 'local' && row.role === 'admin') return true;
    const subjects = (this.env.SIGN_ADMIN_GOOGLE_SUBJECTS ?? '').split(',').map(v => v.trim()).filter(Boolean);
    if (!subjects.length) return false;
    return (await this.rows("SELECT subject FROM identity_link WHERE user_id=? AND provider='google'", uid)).some(row => subjects.includes(row.subject));
  }
  async user(uid: string): Promise<Row> {
    const r = await this.one('SELECT * FROM app_user WHERE id=?', uid);
    return {
      id: uid, email: r.email, nickname: r.nickname, role: r.role,
      languagePreference: r.role === 'merchant' ? 'ko' : r.role === 'learner' ? resolveLearnerLanguage(r.language) : r.language, onboardingComplete: r.onboarding_complete,
      privacyVersion: r.privacy_version, analyticsConsent: r.analytics_consent,
      businessVersion: r.business_version, profileRevision: r.profile_revision,
      canModerate: await this.isAdmin(uid),
      requiredConsents: [r.privacy_version !== PRIVACY ? 'privacy' : '', r.role === 'merchant' && r.business_version !== BUSINESS ? 'business' : ''].filter(Boolean),
    };
  }
  async ready(uid: string): Promise<Row> {
    const u = await this.user(uid);
    requireApi(u.onboardingComplete, 'onboarding_required', 403);
    requireApi(u.privacyVersion === PRIVACY, 'consent_required', 403);
    return u;
  }
  async merchant(uid: string): Promise<Row> {
    const u = await this.ready(uid);
    requireApi(u.role === 'merchant', 'business_required', 403);
    requireApi(u.businessVersion === BUSINESS, 'business_consent_required', 403);
    return u;
  }
  async admin(uid: string): Promise<void> {
    await this.ready(uid);
    requireApi(await this.isAdmin(uid), 'forbidden', 403);
  }
}
export const PRIVACY = '2026-10-30.workers.1';
export const BUSINESS = '2026-10-30.business.workers.1';
export const REVIEW_NOTICE = '2026-10-30.review.1';
export function published(env: Env, alias = 's'): string {
  return env.SIGN_MODE === 'local' ? '' : ` AND ${alias}.demo=FALSE AND ${alias}.publication_verified_at IS NOT NULL`;
}
export function json(value: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(value, { status, headers });
}
