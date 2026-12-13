import { DB, DAY, Problem, boolean, clean, digest, id, integer, now, object, published, requireApi, type Row, type Statement } from './core';

export class Business {
  constructor(public db: DB) {}
  async owned(uid: string, sid: string): Promise<Row> { await this.db.merchant(uid); return this.db.one('SELECT * FROM shop WHERE id=? AND owner_id=?', sid, uid); }
  async shops(uid: string): Promise<Row[]> { await this.db.merchant(uid); return this.db.rows('SELECT * FROM shop WHERE owner_id=? ORDER BY updated_at DESC', uid); }
  async learningId(s: Row): Promise<string> { return `shop:${s.id}:${(await digest(s.sign_text)).slice(0, 16)}`; }
  async publicShops(after = '', ids: string[] = []): Promise<Row[]> {
    requireApi(after.length <= 36 && ids.length <= 100 && ids.every(v => /^[0-9a-f-]{36}$/.test(v)));
    const columns = 's.id,s.name,s.city,s.address,s.description_ko,s.description_en,s.description_ja,s.hours,s.website,s.word_id,s.photo_id,s.sign_text,s.sign_meaning_en,s.sign_meaning_ja,s.offerings_ko,s.offerings_en,s.offerings_ja,s.menu_items,s.demo,s.demo_photo_key';
    const where = "s.status='approved' AND u.role='merchant' AND s.sign_text<>'' AND s.offerings_ko<>'' AND s.offerings_en<>'' AND s.offerings_ja<>''" + published(this.db.env);
    const extra = ids.length ? ' AND s.id IN (SELECT value FROM json_each(?)) ORDER BY s.id' : ' AND s.id>? ORDER BY s.id LIMIT 50';
    const rows = await this.db.rows(`SELECT ${columns} FROM shop s JOIN app_user u ON u.id=s.owner_id WHERE ${where}${extra}`, ids.length ? JSON.stringify(ids) : after);
    return Promise.all(rows.map(async s => ({ ...s, business_registered: true, learning_id: await this.learningId(s) })));
  }
  async save(uid: string, sid: string | null, input: Row): Promise<Row> {
    await this.db.merchant(uid);
    const wordId = input.wordId ?? (sid ? (await this.owned(uid, sid)).word_id : 'G');
    requireApi(['A','B','C','D','E','G'].includes(wordId));
    const intended: Row = { name: clean(input.name,100,true), city: clean(input.city,60,true), address: clean(input.address,200,true), word_id: wordId,
      description_ko: clean(input.descriptionKo,800), description_en: clean(input.descriptionEn,800), description_ja: clean(input.descriptionJa,800),
      hours: clean(input.hours,200), website: clean(input.website,500), photo_id: input.photoId ?? null, rights_confirmed: boolean(input.rightsConfirmed),
      sign_text: clean(input.signText,160), offerings_ko: clean(input.offeringsKo,120), offerings_en: clean(input.offeringsEn,120), offerings_ja: clean(input.offeringsJa,120),
      sign_meaning_en: clean(input.signMeaningEn,240), sign_meaning_ja: clean(input.signMeaningJa,240),
    };
    if (intended.website) { let url: URL | undefined; try { url = new URL(intended.website); } catch {} requireApi(url?.protocol === 'https:' && !url.username && !url.password, 'https_required'); }
    if (intended.photo_id !== null) requireApi(typeof intended.photo_id === 'string' && (await this.db.rows("SELECT id FROM media_file WHERE id=? AND owner_id=? AND state='ready'", intended.photo_id, uid)).length, 'invalid_photo');
    let menus: Row[] | null = null;
    if (input.menuItems != null) {
      requireApi(Array.isArray(input.menuItems) && input.menuItems.length <= 20);
      menus = input.menuItems.map((m: unknown) => { const v = object(m); return { nameKo: clean(v.nameKo,80,true), nameEn: clean(v.nameEn,100), nameJa: clean(v.nameJa,100), priceKrw: integer(v.priceKrw,10000000), available: boolean(v.available,true) }; });
    }
    const target = sid ?? id(), revision = integer(input.revision ?? 0), before = sid ? await this.owned(uid, sid) : null;
    if (before) {
      requireApi(before.revision === revision, 'revision_conflict', 409);
      if (Object.entries(intended).every(([k,v]) => before[k] === v) && (menus === null || JSON.stringify(menus) === JSON.stringify(before.menu_items))) return before;
    }
    const data = { ...intended, menu_items: JSON.stringify(menus ?? before?.menu_items ?? []) }, columns = Object.keys(data);
    const writes: Statement[] = [];
    if (!sid) writes.push([`INSERT INTO shop(id,owner_id,${columns.join(',')},updated_at) VALUES(${Array(columns.length + 3).fill('?').join(',')})`, target, uid, ...Object.values(data), now()]);
    else {
      writes.push([`UPDATE shop SET ${columns.map(k => k + '=?').join(',')},status='draft',review_note='',publication_verified_at=NULL,publication_verification_note='',revision=revision+1,updated_at=?,demo_photo_key=? WHERE id=? AND owner_id=?`, ...Object.values(data), now(), before!.photo_id === intended.photo_id ? before!.demo_photo_key : '', sid, uid]);
      writes.push(["UPDATE campaign SET status='paused' WHERE shop_id=? AND status='active'", sid]);
    }
    writes.push(await this.db.audit(uid,'shop.saved',target));
    const photoPredicate = intended.photo_id === null ? '1' : "EXISTS(SELECT 1 FROM media_file WHERE id=? AND owner_id=? AND state='ready')";
    const guardArgs: unknown[] = intended.photo_id === null ? [] : [intended.photo_id,uid];
    if (sid) { guardArgs.push(sid,uid,revision); await this.db.atomic(`SELECT ${photoPredicate} AND EXISTS(SELECT 1 FROM shop WHERE id=? AND owner_id=? AND revision=?)`, guardArgs, writes); }
    else await this.db.atomic(`SELECT ${photoPredicate}`, guardArgs, writes, 'invalid_photo', 400);
    return this.owned(uid,target);
  }
  async submit(uid: string, sid: string): Promise<Row> {
    const s = await this.owned(uid,sid);
    requireApi(s.photo_id && s.rights_confirmed && /[가-힣]/.test(s.sign_text) && ['sign_text','sign_meaning_en','sign_meaning_ja','offerings_ko','offerings_en','offerings_ja','description_ko','description_en','description_ja'].every(k => s[k]?.trim()), 'publication_incomplete');
    requireApi(['draft','rejected'].includes(s.status), 'invalid_status', 409);
    await this.db.atomic('SELECT COUNT(*)=1 FROM shop WHERE id=? AND owner_id=? AND revision=?', [sid,uid,s.revision], [
      ["UPDATE shop SET status='pending',revision=revision+1,updated_at=? WHERE id=?",now(),sid], await this.db.audit(uid,'shop.submitted',sid),
    ]);
    return this.owned(uid,sid);
  }
  async review(uid: string, sid: string, input: Row): Promise<Row> {
    await this.db.admin(uid); const s = await this.db.one('SELECT * FROM shop WHERE id=?',sid);
    requireApi(s.status === 'pending', 'invalid_status', 409);
    const approved = boolean(input.approved), checked = boolean(input.contentChecked), note = clean(input.note,500), revision = integer(input.revision);
    if (approved) requireApi(s.sign_meaning_en?.trim() && s.sign_meaning_ja?.trim(), 'publication_incomplete');
    if (approved && this.db.env.SIGN_MODE !== 'local') requireApi(checked && note.length >= 10 && s.rights_confirmed, 'publication_verification_required');
    await this.db.atomic("SELECT COUNT(*)=1 FROM shop WHERE id=? AND status='pending' AND revision=?", [sid,revision], [
      ['UPDATE shop SET status=?,review_note=?,revision=revision+1,publication_verified_at=?,publication_verification_note=? WHERE id=?',approved?'approved':'rejected',note,approved&&checked?now():null,checked?note:'',sid],
      await this.db.audit(uid,'shop.reviewed',sid),
    ]);
    return this.db.one('SELECT * FROM shop WHERE id=?',sid);
  }
  async suspend(uid: string,sid: string,input: Row): Promise<Row> {
    await this.db.admin(uid); const note = clean(input.note,500,true), revision = integer(input.revision);
    await this.db.atomic("SELECT COUNT(*)=1 FROM shop WHERE id=? AND status='approved' AND revision=?",[sid,revision],[
      ["UPDATE shop SET status='paused',review_note=?,revision=revision+1,updated_at=? WHERE id=?",note,now(),sid],
      ["UPDATE campaign SET status='paused' WHERE shop_id=? AND status='active'",sid],
      ['UPDATE place_report SET resolved=TRUE WHERE shop_id=?',sid],await this.db.audit(uid,'shop.suspended',sid),
    ]);
    return this.db.one('SELECT * FROM shop WHERE id=?',sid);
  }
  async campaign(uid: string,sid: string,input: Row): Promise<never> {
    const s = await this.owned(uid,sid); requireApi(s.status === 'approved','shop_not_approved',409);
    requireApi(['priority_7_days','priority_30_days'].includes(input.product)); throw new Problem('payments_not_configured',503);
  }
  async event(uid: string,input: Row): Promise<Row> {
    const u = await this.db.ready(uid); requireApi(u.role==='learner','learner_required',403);
    if (!u.analyticsConsent) return { recorded:false };
    requireApi(typeof input.id==='string' && /^[A-Za-z0-9-]{16,80}$/.test(input.id));
    requireApi(['impression','detail','save','map','website','menu'].includes(input.kind));
    const source=input.source??'discover', session=input.sessionId??'', surface=input.surface??'', visible=integer(input.visibleMs??0,3600000);
    requireApi(['discover','study','study_organic','saved'].includes(source));
    requireApi(typeof session==='string' && (session==='' || /^[A-Za-z0-9-]{8,80}$/.test(session)));
    requireApi(['','new','review','practice','result','explore','saved','detail','check'].includes(surface));
    await this.db.one("SELECT s.id FROM shop s WHERE s.id=? AND s.status='approved'"+published(this.db.env),input.shopId);
    if (source==='study_organic') {
      requireApi(input.placementId==null,'invalid_placement',403);
      const sign=(await this.publicShops('',[input.shopId]))[0];
      requireApi(sign && sign.photo_id && input.signId===sign.learning_id,'invalid_sign',403);
    }
    if (source==='study') {
      requireApi(input.placementId,'placement_required');
      requireApi((await this.db.rows('SELECT id FROM placement WHERE id=? AND user_id=? AND shop_id=? AND expires_at>?',input.placementId,uid,input.shopId,now())).length,'invalid_placement',403);
    } else requireApi(input.placementId==null,'invalid_placement',403);
    const qualified=input.kind==='impression' && visible>=2000 && session!=='' && ['new','review','practice'].includes(surface) && source==='study_organic';
    // Consent is checked again in the INSERT so withdrawal and event capture cannot race.
    const changed=await this.db.run(`INSERT OR IGNORE INTO activity_event(id,user_hash,shop_id,placement_id,kind,source,created_at,session_id,surface,qualified)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM app_user WHERE id=? AND analytics_consent=TRUE) AND EXISTS(SELECT 1 FROM shop s WHERE s.id=? AND s.status='approved'${published(this.db.env)})`,
      input.id,await digest(uid),input.shopId,input.placementId??null,input.kind,source,now(),session,surface,qualified,uid,input.shopId);
    return { recorded:changed===1 };
  }
  async placement(uid:string,input:Row):Promise<Row> {
    const u=await this.db.ready(uid); if(!u.analyticsConsent || !boolean(input.adsEnabled,true) || u.role!=='learner')return {};
    requireApi(typeof input.sessionId==='string'&&/^[A-Za-z0-9-]{8,80}$/.test(input.sessionId));
    requireApi(Array.isArray(input.newWordIds)&&new Set(input.newWordIds).size===5&&input.newWordIds.every((v:unknown)=>['A','B','C','D','E'].includes(v as string)));
    const old=(await this.db.rows('SELECT * FROM placement WHERE user_id=? AND session_id=?',uid,input.sessionId))[0]; if(old)return old;
    const c=(await this.db.rows("SELECT c.id,c.shop_id,s.word_id FROM campaign c JOIN shop s ON s.id=c.shop_id WHERE c.status='active' AND c.starts_at<=? AND c.ends_at>? AND s.status='approved'"+published(this.db.env)+' ORDER BY c.created_at LIMIT 1',now(),now()))[0];
    if(!c)return {};
    await this.db.run('INSERT OR IGNORE INTO placement VALUES(?,?,?,?,?,?,?)',id(),c.id,c.shop_id,uid,c.word_id,input.sessionId,now()+3600000);
    return this.db.one('SELECT * FROM placement WHERE user_id=? AND session_id=?',uid,input.sessionId);
  }
  async report(uid:string,input:Row):Promise<Row> {
    await this.db.ready(uid); await this.db.one("SELECT s.id FROM shop s WHERE s.id=? AND s.status='approved'"+published(this.db.env),input.shopId);
    requireApi(['incorrect','inappropriate','rights','other'].includes(input.reason));
    await this.db.run('INSERT INTO place_report VALUES(?,?,?,?,?,?,?)',id(),input.shopId,await digest(uid),input.reason,clean(input.note,500),false,now()); return {ok:true};
  }
  async reports(uid:string):Promise<Row[]> { await this.db.admin(uid); return this.db.rows('SELECT r.id,r.shop_id,r.reason,r.note,r.created_at,s.name,s.revision,s.status FROM place_report r JOIN shop s ON s.id=r.shop_id WHERE r.resolved=FALSE ORDER BY r.created_at LIMIT 100'); }
  async resolve(uid:string,rid:string):Promise<Row> {
    await this.db.admin(uid);await this.db.atomic('SELECT COUNT(*)=1 FROM place_report WHERE id=?',[rid],[['UPDATE place_report SET resolved=TRUE WHERE id=?',rid],await this.db.audit(uid,'report.resolved',rid)],'not_found',404);return {ok:true};
  }
  async dashboard(uid:string,days:number,shopId:string):Promise<Row> {
    await this.db.merchant(uid);requireApi([7,30,90].includes(days));if(shopId)await this.owned(uid,shopId);
    const today=Math.floor((now()+32400000)/DAY),start=today-days+1,since=start*DAY-32400000,until=(today+1)*DAY-32400000;
    const where='s.owner_id=? AND e.created_at>=? AND e.created_at<?'+(shopId?' AND s.id=?':'');
    const args:unknown[]=[uid,since,until,...(shopId?[shopId]:[])];
    // Aggregate in SQL. Raw learner events never leave the API for the merchant dashboard.
    const queries:Statement[]=[
      [`SELECT e.kind,COUNT(*) AS total,COUNT(DISTINCT CASE WHEN e.kind<>'impression' OR e.qualified=TRUE THEN e.user_hash END) AS unique_total FROM activity_event e JOIN shop s ON s.id=e.shop_id WHERE ${where} GROUP BY e.kind`,...args],
      [`SELECT CAST((e.created_at+32400000)/86400000 AS INTEGER) AS day_bucket,COUNT(*) AS total FROM activity_event e JOIN shop s ON s.id=e.shop_id WHERE ${where} GROUP BY day_bucket ORDER BY day_bucket`,...args],
      [`SELECT e.shop_id,e.kind,COUNT(*) AS total FROM activity_event e JOIN shop s ON s.id=e.shop_id WHERE ${where} GROUP BY e.shop_id,e.kind`,...args],
      [`SELECT COUNT(*) AS exposures,COUNT(DISTINCT e.user_hash) AS reach FROM activity_event e JOIN shop s ON s.id=e.shop_id WHERE ${where} AND e.qualified=TRUE`,...args],
      [`SELECT e.shop_id,COUNT(*) AS exposures,COUNT(DISTINCT e.user_hash) AS reach FROM activity_event e JOIN shop s ON s.id=e.shop_id WHERE ${where} AND e.qualified=TRUE GROUP BY e.shop_id`,...args],
      [`SELECT e.surface,COUNT(*) AS total FROM activity_event e JOIN shop s ON s.id=e.shop_id WHERE ${where} AND e.qualified=TRUE GROUP BY e.surface`,...args],
      ['SELECT * FROM campaign WHERE owner_id=? ORDER BY created_at DESC',uid],
    ];
    const results=(await this.db.batch(queries)).map(r=>r.results as Row[]),own=await this.shops(uid),date=(day:number)=>new Date(day*DAY).toISOString().slice(0,10);
    return {totals:Object.fromEntries(results[0].map(r=>[r.kind,r.total])),uniqueActions:Object.fromEntries(results[0].filter(r=>r.unique_total>0).map(r=>[r.kind,r.unique_total])),
      daily:Array.from({length:days},(_,i)=>({date:date(start+i),count:results[1].find(r=>r.day_bucket===start+i)?.total??0})),periodStart:date(start),periodEnd:date(today),selectedShopId:shopId,
      byShop:own.filter(s=>!shopId||s.id===shopId).map(s=>({id:s.id,name:s.name,totals:Object.fromEntries(results[2].filter(r=>r.shop_id===s.id).map(r=>[r.kind,r.total])),uniqueReach:results[4].find(r=>r.shop_id===s.id)?.reach??0,qualifiedImpressions:results[4].find(r=>r.shop_id===s.id)?.exposures??0})),
      uniqueReach:results[3][0].reach,qualifiedImpressions:results[3][0].exposures,bySurface:Object.fromEntries(results[5].map(r=>[r.surface,r.total])),measurementVersion:2,shops:own,campaigns:results[6].map(r=>({...r,trial:!!r.trial})),periodDays:days,timezone:'Asia/Seoul',paymentsEnabled:false};
  }
}
