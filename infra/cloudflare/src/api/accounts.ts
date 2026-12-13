import { DB, BUSINESS, PRIVACY, boolean, clean, digest, id, integer, now, object, requireApi, type Row, type Statement } from './core';
import { termSections } from './terms-content';
import { validateStudy } from './study';
import { resolveLearnerLanguage } from '../../../../packages/domain/onboarding';

export async function document(kind: string, language: string): Promise<Row> {
  requireApi(['privacy', 'business'].includes(kind));
  const lang = kind === 'business' ? 'ko' : ['en', 'ja', 'ko'].includes(language) ? language : 'en';
  const sections = termSections[kind === 'business' ? 'business' : lang as 'ko' | 'en' | 'ja'];
  return { kind, version: kind === 'business' ? BUSINESS : PRIVACY, language: lang,
    title: kind === 'business' ? '사업자 이용약관 및 개인정보 안내' : lang === 'ko' ? '개인정보 수집·이용 안내' : lang === 'ja' ? '個人情報の取り扱い' : 'Privacy notice',
    sections, documentHash: await digest(JSON.stringify(sections)),
  };
}
export async function analyticsWrites(db: DB, uid: string, enabled: boolean): Promise<Statement[]> {
  return [
    ['UPDATE app_user SET analytics_consent=? WHERE id=?', enabled, uid],
    ...(!enabled ? [['DELETE FROM activity_event WHERE user_hash=?', await digest(uid)] as Statement] : []),
    await db.audit(uid, 'analytics.updated'),
  ];
}
export class Accounts {
  constructor(public db: DB) {}
  async consent(uid: string, kind: string, input: Row): Promise<Row> {
    const doc = await document(kind, input.language ?? 'en');
    requireApi(boolean(input.accepted), 'consent_required');
    requireApi(input.version === doc.version && input.documentHash === doc.documentHash, 'terms_changed', 409);
    const writes: Statement[] = kind === 'privacy' ? [
      ['UPDATE app_user SET privacy_version=?,privacy_hash=? WHERE id=?', doc.version, doc.documentHash, uid],
      ...await analyticsWrites(this.db, uid, boolean(input.analytics)),
    ] : [['UPDATE app_user SET business_version=?,business_hash=? WHERE id=?', doc.version, doc.documentHash, uid]];
    writes.push(['INSERT INTO consent_receipt VALUES(?,?,?,?,?,?,?,?)', id(), uid, kind, doc.version, doc.documentHash, doc.language, true, now()]);
    await this.db.batch(writes);
    return this.db.user(uid);
  }
  async analytics(uid: string, input: Row): Promise<Row> {
    await this.db.ready(uid);
    requireApi(Object.keys(input).length === 1 && 'enabled' in input);
    await this.db.batch(await analyticsWrites(this.db, uid, boolean(input.enabled)));
    return this.db.user(uid);
  }
  async draft(uid: string): Promise<Row> {
    const r = (await this.db.rows('SELECT body,revision FROM onboarding_draft WHERE user_id=?', uid))[0];
    return { draft: r ? JSON.parse(r.body) : {}, revision: r?.revision ?? 0 };
  }
  async saveDraft(uid: string, input: Row): Promise<Row> {
    const u = await this.db.user(uid);
    requireApi(u.privacyVersion === PRIVACY, 'consent_required', 403);
    requireApi(!u.onboardingComplete, 'already_complete', 409);
    const draft = object(input.draft), revision = integer(input.revision);
    const allowed = ['flowVersion','step','nickname','role','languagePreference','name','city','address','wordId','descriptionKo','descriptionEn','descriptionJa','hours','website','photoId','rightsConfirmed'];
    requireApi(Object.keys(draft).every(key => allowed.includes(key)));
    const body = JSON.stringify(draft); requireApi(body.length <= 12000);
    await this.db.atomic('SELECT NOT onboarding_complete AND privacy_version=? AND COALESCE((SELECT revision FROM onboarding_draft WHERE user_id=?),0)=? FROM app_user WHERE id=?', [PRIVACY, uid, revision, uid], [
      ['INSERT INTO onboarding_draft VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET body=excluded.body,revision=excluded.revision,updated_at=excluded.updated_at', uid, body, revision + 1, now()],
    ]);
    return { draft, revision: revision + 1 };
  }
  async complete(uid: string, input: Row): Promise<Row> {
    const u = await this.db.user(uid), current = await this.draft(uid), revision = integer(input.revision);
    requireApi(!u.onboardingComplete, 'already_complete', 409);
    requireApi(u.privacyVersion === PRIVACY, 'consent_required', 403);
    requireApi(current.revision === revision, 'revision_conflict', 409);
    const d = current.draft, nickname = clean(d.nickname, 32, true), role = clean(d.role, 16, true);
    requireApi(['learner', 'merchant'].includes(role));
    const preference = role === 'merchant' ? 'ko' : clean(d.languagePreference, 16, true);
    requireApi(['ko','en','ja','system'].includes(preference));
    const language = role === 'merchant' ? 'ko' : resolveLearnerLanguage(preference);
    const writes: Statement[] = [];
    if (role === 'merchant') {
      requireApi(u.businessVersion === BUSINESS, 'business_consent_required', 403);
      const wordId = d.wordId ?? 'G';
      requireApi(['A','B','C','D','E','G'].includes(wordId));
      writes.push(['INSERT INTO shop(id,owner_id,name,city,address,word_id,updated_at) VALUES(?,?,?,?,?,?,?)', id(), uid, clean(d.name, 100, true), clean(d.city, 60, true), clean(d.address, 200, true), wordId, now()]);
    }
    writes.push(['UPDATE app_user SET nickname=?,role=?,language=?,onboarding_complete=TRUE,profile_revision=profile_revision+1 WHERE id=?', nickname, role, language, uid], ['DELETE FROM onboarding_draft WHERE user_id=?', uid], await this.db.audit(uid, 'account.completed'));
    await this.db.atomic('SELECT NOT onboarding_complete AND privacy_version=? AND (?<>\'merchant\' OR business_version=?) AND COALESCE((SELECT revision FROM onboarding_draft WHERE user_id=?),0)=? FROM app_user WHERE id=?', [PRIVACY, role, BUSINESS, uid, revision, uid], writes);
    return this.db.user(uid);
  }
  async profile(uid: string, input: Row): Promise<Row> {
    const u = await this.db.ready(uid), nickname = clean(input.nickname, 32, true), revision = integer(input.profileRevision);
    requireApi(u.role === 'merchant' || ['ko','en','ja','system'].includes(input.languagePreference));
    const language = u.role === 'merchant' ? 'ko' : resolveLearnerLanguage(input.languagePreference);
    requireApi(await this.db.run('UPDATE app_user SET nickname=?,language=?,profile_revision=profile_revision+1 WHERE id=? AND profile_revision=?', nickname, language, uid, revision) === 1, 'revision_conflict', 409);
    return this.db.user(uid);
  }
  async study(uid: string, installation: string): Promise<Row> {
    await this.db.ready(uid); requireApi(/^[A-Za-z0-9-]{8,80}$/.test(installation));
    const r = (await this.db.rows('SELECT body,revision FROM study_snapshot WHERE user_id=? AND installation_id=?', uid, installation))[0];
    return { state: { progress: {}, daily: {}, saved: [], hidden: [], ...(r ? JSON.parse(r.body) : {}) }, revision: r?.revision ?? 0 };
  }
  async studySave(uid: string, input: Row): Promise<Row> {
    requireApi((await this.db.ready(uid)).role === 'learner', 'learner_required', 403);
    requireApi(typeof input.installationId === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(input.installationId));
    const revision = integer(input.revision), state = object(input.state); validateStudy(state);
    const body = JSON.stringify(state); requireApi(body.length <= 250000, 'study_too_large', 413);
    await this.db.atomic('SELECT COALESCE((SELECT revision FROM study_snapshot WHERE user_id=? AND installation_id=?),0)=?', [uid, input.installationId, revision], [
      ['INSERT INTO study_snapshot VALUES(?,?,?,?,?) ON CONFLICT(user_id,installation_id) DO UPDATE SET body=excluded.body,revision=excluded.revision,updated_at=excluded.updated_at', uid, input.installationId, revision + 1, body, now()],
    ]);
    return { state, revision: revision + 1 };
  }
}
