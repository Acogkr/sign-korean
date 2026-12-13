import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { DB, DAY, Problem, clean, digest, id, now, requireApi, secret, type Row, type Statement } from './core';

let googleKeys: JWTVerifyGetKey | undefined;
export async function verifyGoogle(token: string, audiences: string[], keys?: JWTVerifyGetKey, presenters: string[] = audiences): Promise<Row> {
  try {
    const resolver = keys ?? (googleKeys ??= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 5000, cooldownDuration: 30_000, cacheMaxAge: 3_600_000 }));
    const { payload } = await jwtVerify(token, resolver, {
      algorithms: ['RS256'], issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: audiences, requiredClaims: ['sub', 'exp', 'iat', 'nonce'], clockTolerance: 0,
    });
    requireApi(typeof payload.iat === 'number' && payload.iat <= now() / 1000 + 60, 'invalid_identity', 401);
    requireApi(typeof payload.sub === 'string' && payload.sub.length > 0 && payload.sub.length <= 255, 'invalid_identity', 401);
    // Never merge identities on an email string. Google sub is the durable identity.
    // Android may present a token addressed to the web client. Keep these allowlists separate.
    if (payload.azp !== undefined) requireApi(typeof payload.azp === 'string' && presenters.includes(payload.azp), 'invalid_identity', 401);
    return payload;
  } catch { throw new Problem('invalid_identity', 401); }
}
export class Auth {
  constructor(public db: DB) {}
  audiences(): string[] { return (this.db.env.SIGN_GOOGLE_CLIENT_IDS ?? '').split(',').map(v => v.trim()).filter(Boolean); }
  presenters(): string[] { return [...this.audiences(), ...(this.db.env.SIGN_GOOGLE_ANDROID_CLIENT_IDS ?? '').split(',').map(v => v.trim()).filter(Boolean)]; }
  config(): Row { return { googleEnabled: this.audiences().length > 0, appleEnabled: false, googleWebClientId: this.audiences()[0] ?? '', paymentsEnabled: false }; }
  async challenge(provider: unknown = 'google'): Promise<Row> {
    requireApi(provider === 'google', 'provider_not_configured', 503);
    requireApi(this.audiences().length, 'provider_not_configured', 503);
    const challengeId = id(), nonce = secret();
    await this.db.run('INSERT INTO auth_challenge VALUES(?,?,?,?)', challengeId, 'google', await digest(nonce), now() + 300_000);
    return { challengeId, nonce };
  }
  async tokenWrites(family: string): Promise<{ pair: Row; statements: Statement[] }> {
    const accessToken = secret(), refreshToken = secret(), expiresAt = now() + 900_000;
    return { pair: { accessToken, refreshToken, expiresAt }, statements: [
      ['INSERT INTO access_session VALUES(?,?,?)', await digest(accessToken), family, expiresAt],
      ['INSERT INTO refresh_session VALUES(?,?,FALSE)', await digest(refreshToken), family],
    ] };
  }
  async issue(uid: string): Promise<Row> {
    const family = id(), tokens = await this.tokenWrites(family);
    await this.db.batch([['INSERT INTO session_family VALUES(?,?,?,?,FALSE)', family, uid, now(), now() + 30 * DAY], ...tokens.statements]);
    return { ...tokens.pair, user: await this.db.user(uid) };
  }
  async login(input: Row): Promise<Row> {
    const token = clean(input.idToken, 16_000, true), cid = clean(input.challengeId, 36, true);
    requireApi(token.length >= 100);
    const c = (await this.db.rows('SELECT * FROM auth_challenge WHERE id=?', cid))[0];
    requireApi(c && c.expires_at > now() && c.provider === 'google', 'challenge_expired', 401);
    const jwt = await verifyGoogle(token, this.audiences(), undefined, this.presenters());
    requireApi(typeof jwt.nonce === 'string' && await digest(jwt.nonce) === c.nonce_hash, 'invalid_nonce', 401);
    return this.completeLogin(cid, jwt);
  }
  // Only called after signature, issuer, audience and nonce verification in login().
  async completeLogin(cid: string, jwt: Row): Promise<Row> {
    const identity = (await this.db.rows("SELECT user_id FROM identity_link WHERE provider='google' AND subject=?", jwt.sub))[0];
    const uid = identity?.user_id ?? id(), family = id(), tokens = await this.tokenWrites(family);
    const statements: Statement[] = [['DELETE FROM auth_challenge WHERE id=?', cid]];
    if (!identity) {
      const email = clean(jwt.email, 254, true);
      requireApi(jwt.email_verified === true || jwt.email_verified === 'true', 'email_unverified', 401);
      requireApi(!(await this.db.rows('SELECT id FROM app_user WHERE email=?', email)).length, 'account_link_required', 409);
      statements.push(['INSERT INTO app_user(id,email,created_at) VALUES(?,?,?)', uid, email, now()], ['INSERT INTO identity_link VALUES(?,?,?)', 'google', jwt.sub, uid]);
    }
    statements.push(['INSERT INTO session_family VALUES(?,?,?,?,FALSE)', family, uid, now(), now() + 30 * DAY], ...tokens.statements);
    await this.db.atomic('SELECT COUNT(*)=1 FROM auth_challenge WHERE id=? AND expires_at>?', [cid, now()], statements, 'challenge_used', 401);
    return { ...tokens.pair, user: await this.db.user(uid) };
  }
  async refresh(value: unknown, expected: string | null = null): Promise<Row> {
    requireApi(typeof value === 'string' && value.length >= 32 && value.length <= 200, 'unauthorized', 401);
    const hash = await digest(value);
    const row = (await this.db.rows('SELECT r.used,r.family_id,f.user_id,f.expires_at,f.revoked FROM refresh_session r JOIN session_family f ON f.id=r.family_id WHERE r.token_hash=?', hash))[0];
    requireApi(row, 'session_expired', 401);
    requireApi(expected === null || expected === row.user_id, 'session_changed', 409);
    if (row.used) { await this.db.run('UPDATE session_family SET revoked=TRUE WHERE id=?', row.family_id); throw new Problem('session_expired', 401); }
    requireApi(!row.revoked && row.expires_at > now(), 'session_expired', 401);
    const tokens = await this.tokenWrites(row.family_id);
    try {
      await this.db.atomic('SELECT COUNT(*)=1 FROM refresh_session r JOIN session_family f ON f.id=r.family_id WHERE r.token_hash=? AND r.used=FALSE AND f.revoked=FALSE AND f.expires_at>?', [hash, now()], [
        ['UPDATE refresh_session SET used=TRUE WHERE token_hash=?', hash], ...tokens.statements,
      ], 'session_expired', 401);
    } catch (error) {
      if (error instanceof Problem && error.code === 'session_expired') await this.db.run('UPDATE session_family SET revoked=TRUE WHERE id=?', row.family_id);
      throw error;
    }
    return { ...tokens.pair, user: await this.db.user(row.user_id) };
  }
  async authenticate(token: string): Promise<string | null> {
    if (token.length < 32 || token.length > 200) return null;
    return (await this.db.rows('SELECT f.user_id FROM access_session a JOIN session_family f ON f.id=a.family_id WHERE a.token_hash=? AND a.expires_at>? AND f.expires_at>? AND f.revoked=FALSE', await digest(token), now(), now()))[0]?.user_id ?? null;
  }
  async logout(uid: string, all: boolean, token: string): Promise<void> {
    if (all) await this.db.run('UPDATE session_family SET revoked=TRUE WHERE user_id=?', uid);
    else await this.db.run('UPDATE session_family SET revoked=TRUE WHERE user_id=? AND id IN (SELECT family_id FROM access_session WHERE token_hash=?)', uid, await digest(token));
  }
  async fresh(uid: string, token: string): Promise<void> {
    requireApi((await this.db.rows('SELECT f.id FROM session_family f JOIN access_session a ON a.family_id=f.id WHERE f.user_id=? AND a.token_hash=? AND f.created_at>? AND f.revoked=FALSE', uid, await digest(token), now() - 300_000)).length, 'reauthentication_required', 403);
  }
}
export function cookie(headers: Headers, secure: boolean, name: string, value: string, age: number, path = '/api/v1', httpOnly = true): void {
  headers.append('Set-Cookie', `${name}=${value}; Path=${path}; Max-Age=${age}; SameSite=Strict${httpOnly ? '; HttpOnly' : ''}${secure ? '; Secure' : ''}`);
}
export function sessionCookies(headers: Headers, secure: boolean, pair: Row): void {
  cookie(headers, secure, 'SK_SESSION', pair.accessToken, 900);
  cookie(headers, secure, 'SK_REFRESH', pair.refreshToken, 30 * 86400, '/api/v1/auth');
}
export function clearCookies(headers: Headers, secure: boolean): void {
  cookie(headers, secure, 'SK_SESSION', '', 0);
  cookie(headers, secure, 'SK_REFRESH', '', 0, '/api/v1/auth');
}
