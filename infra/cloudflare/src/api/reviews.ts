import { DB, REVIEW_NOTICE, boolean, clean, id, integer, now, published, requireApi, type Row, type Statement } from './core';
const columns='r.id,r.rating,r.body,r.language,r.updated_at,u.nickname';
export class Reviews {
  constructor(public db:DB){}
  async published(sid:string):Promise<void>{await this.db.one("SELECT s.id FROM shop s WHERE s.id=? AND s.status='approved'"+published(this.db.env),sid);}
  async list(uid:string,sid:string):Promise<Row>{
    await this.db.ready(uid);await this.published(sid);
    const summary=await this.db.one("SELECT COUNT(*) AS total,AVG(rating) AS average FROM customer_review WHERE shop_id=? AND status='approved'",sid);
    const items=await this.db.rows(`SELECT ${columns} FROM customer_review r JOIN app_user u ON u.id=r.user_id WHERE r.shop_id=? AND r.status='approved' ORDER BY r.updated_at DESC,r.id DESC LIMIT 20`,sid);
    const mine=(await this.db.rows(`SELECT ${columns},r.status,r.revision,r.moderation_note FROM customer_review r JOIN app_user u ON u.id=r.user_id WHERE r.shop_id=? AND r.user_id=?`,sid,uid))[0]??null;
    return {count:summary.total,average:summary.average,items,mine};
  }
  async save(uid:string,sid:string,input:Row):Promise<Row>{
    requireApi((await this.db.ready(uid)).role==='learner','learner_required',403);await this.published(sid);
    requireApi(boolean(input.noticeAccepted),'review_notice_required');const rating=integer(input.rating,5,1),revision=integer(input.revision??0),body=clean(input.body,1000,true);
    requireApi(['en','ja','ko'].includes(input.language)&&body.length>=5);
    const old=(await this.db.rows('SELECT * FROM customer_review WHERE shop_id=? AND user_id=?',sid,uid))[0],writes:Statement[]=[];
    if(!old){
      requireApi(revision===0&&input.reviewId==null,'revision_conflict',409);
      writes.push(['INSERT INTO customer_review(id,shop_id,user_id,rating,body,language,notice_version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',id(),sid,uid,rating,body,input.language,REVIEW_NOTICE,now(),now()]);
    }else{
      requireApi(old.id===input.reviewId&&old.revision===revision,'revision_conflict',409);
      writes.push(["UPDATE customer_review SET rating=?,body=?,language=?,status='pending',moderation_note='',revision=revision+1,notice_version=?,updated_at=? WHERE id=?",rating,body,input.language,REVIEW_NOTICE,now(),old.id],['DELETE FROM customer_review_report WHERE review_id=?',old.id]);
    }
    writes.push(await this.db.audit(uid,'customer_review.submitted',sid));
    const predicate=old?'EXISTS(SELECT 1 FROM customer_review WHERE id=? AND user_id=? AND revision=?)':'NOT EXISTS(SELECT 1 FROM customer_review WHERE shop_id=? AND user_id=?)';
    await this.db.atomic(`SELECT ${predicate} AND EXISTS(SELECT 1 FROM shop s WHERE s.id=? AND s.status='approved'${published(this.db.env)})`,[...(old?[old.id,uid,revision]:[sid,uid]),sid],writes);
    return this.list(uid,sid);
  }
  async delete(uid:string,sid:string,input:Row):Promise<Row>{
    await this.db.ready(uid);const rid=clean(input.reviewId,36,true),revision=integer(input.revision);
    await this.db.atomic('SELECT COUNT(*)=1 FROM customer_review WHERE shop_id=? AND user_id=? AND id=? AND revision=?',[sid,uid,rid,revision],[['DELETE FROM customer_review WHERE id=?',rid],await this.db.audit(uid,'customer_review.deleted',sid)]);return {ok:true};
  }
  async report(uid:string,rid:string):Promise<Row>{
    await this.db.ready(uid);await this.db.one("SELECT r.id FROM customer_review r JOIN shop s ON s.id=r.shop_id WHERE r.id=? AND r.status='approved' AND s.status='approved'"+published(this.db.env),rid);
    await this.db.run('INSERT OR IGNORE INTO customer_review_report VALUES(?,?,?)',rid,uid,now());return {ok:true};
  }
  async queue(uid:string):Promise<Row[]>{await this.db.admin(uid);return this.db.rows(`SELECT ${columns},r.status,r.revision,r.shop_id,s.name AS shop_name,(SELECT COUNT(*) FROM customer_review_report rr WHERE rr.review_id=r.id) AS report_count FROM customer_review r JOIN app_user u ON u.id=r.user_id JOIN shop s ON s.id=r.shop_id WHERE r.status='pending' OR EXISTS(SELECT 1 FROM customer_review_report rr WHERE rr.review_id=r.id) ORDER BY r.updated_at LIMIT 100`);}
  async moderate(uid:string,rid:string,input:Row):Promise<Row>{
    await this.db.admin(uid);const approved=boolean(input.approved),revision=integer(input.revision),note=clean(input.note,500);
    await this.db.atomic('SELECT COUNT(*)=1 FROM customer_review WHERE id=? AND revision=?',[rid,revision],[['UPDATE customer_review SET status=?,moderation_note=?,revision=revision+1 WHERE id=?',approved?'approved':'rejected',note,rid],['DELETE FROM customer_review_report WHERE review_id=?',rid],await this.db.audit(uid,'customer_review.moderated',rid)]);return {ok:true};
  }
}
