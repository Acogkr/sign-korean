import { Auth } from './auth';
import { accountDeletionWrites } from './media';
import { DB, DAY, digest, id, integer, now, requireApi, type Row, type Statement } from './core';

export class Developer {
  constructor(private db: DB) {}
  async allowed(uid: string): Promise<boolean> {
    const subjects = (this.db.env.SIGN_DEVELOPER_GOOGLE_SUBJECTS ?? '').split(',').map(v => v.trim()).filter(Boolean);
    if (!subjects.length) return false;
    const identities = await this.db.rows("SELECT subject FROM identity_link WHERE user_id=? AND provider='google'", uid);
    return identities.some(row => subjects.includes(row.subject));
  }
  async config(uid: string, token: string): Promise<Row> {
    if (!await this.allowed(uid)) return { enabled: false };
    const counts = await this.db.one('SELECT (SELECT COUNT(*) FROM shop WHERE owner_id=?) AS shops,(SELECT COUNT(*) FROM media_file WHERE owner_id=?) AS photos', uid, uid);
    const family = (await this.db.rows('SELECT f.created_at FROM session_family f JOIN access_session a ON a.family_id=f.id WHERE f.user_id=? AND a.token_hash=? AND f.revoked=FALSE', uid, await digest(token)))[0];
    return { enabled: true, ...counts, reauthenticateAfter: family ? family.created_at + 300_000 : 0 };
  }
  async reset(uid: string, token: string, input: Row): Promise<Row> {
    requireApi(await this.allowed(uid), 'developer_forbidden', 403);
    requireApi(input.confirmation === 'RESET_MY_TEST_ACCOUNT' && input.accountId === uid, 'confirmation_required');
    requireApi(Object.keys(input).every(k => ['confirmation','accountId','profileRevision'].includes(k)));
    const revision = integer(input.profileRevision);
    const auth = new Auth(this.db);
    await auth.fresh(uid, token);
    const previous = await this.db.one('SELECT email FROM app_user WHERE id=?', uid);
    const identities = await this.db.rows('SELECT provider,subject FROM identity_link WHERE user_id=?', uid);
    requireApi(identities.some(row => row.provider === 'google'), 'developer_forbidden', 403);
    // A new ID ensures old client study queues cannot attach to the fresh account.
    const nextId = id(), family = id(), time = now(), tokens = await auth.tokenWrites(family);
    const writes: Statement[] = [
      ...await accountDeletionWrites(this.db, uid),
      ['INSERT INTO app_user(id,email,created_at) VALUES(?,?,?)', nextId, previous.email, time],
      ...identities.map(row => ['INSERT INTO identity_link VALUES(?,?,?)', row.provider, row.subject, nextId] as Statement),
      ['INSERT INTO session_family VALUES(?,?,?,?,FALSE)', family, nextId, time, time + 30 * DAY],
      ...tokens.statements,
      await this.db.audit(nextId, 'developer.account_reset'),
    ];
    await this.db.atomic('SELECT COUNT(*)=1 FROM app_user u JOIN session_family f ON f.user_id=u.id JOIN access_session a ON a.family_id=f.id WHERE u.id=? AND u.profile_revision=? AND a.token_hash=? AND a.expires_at>? AND f.revoked=FALSE AND f.expires_at>? AND f.created_at>?',
      [uid, revision, await digest(token), time, time, time - 300_000], writes, 'reset_conflict', 409);
    return { ...tokens.pair, user: await this.db.user(nextId) };
  }
}
