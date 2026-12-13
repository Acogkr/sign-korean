import { DB, DAY, Problem, digest, id, now, published, requireApi, type Row, type Statement } from './core';

export const MAX_PHOTO = 1024*1024;
// Clients decode, orient and resize. Server validates JPEG framing/dimensions and
// strips every APP/COM metadata segment. No WASM image decoder or billed transform.
export function sanitizeJpeg(bytes:Uint8Array):Uint8Array {
  requireApi(bytes.length>=4&&bytes[0]===255&&bytes[1]===216,'invalid_photo');
  const parts:Uint8Array[]=[bytes.subarray(0,2)];let at=2,frame=false,scan=false,ended=false;
  while(at<bytes.length){
    const start=at;requireApi(bytes[at++]===255,'invalid_photo');while(bytes[at]===255)at++;
    const marker=bytes[at++];
    if(marker===217){parts.push(new Uint8Array([255,217]));ended=true;break;}
    requireApi(marker!==undefined&&marker!==0&&marker!==216&&!(marker>=208&&marker<=215),'invalid_photo');
    requireApi(at+2<=bytes.length,'invalid_photo');const length=bytes[at]*256+bytes[at+1],end=at+length;
    requireApi(length>=2&&end<=bytes.length,'invalid_photo');
    if(marker>=192&&marker<=207&&![196,200,204].includes(marker)){
      requireApi([192,194].includes(marker)&&length>=8&&!frame,'invalid_photo');
      const height=bytes[at+3]*256+bytes[at+4],width=bytes[at+5]*256+bytes[at+6],components=bytes[at+7];
      requireApi(bytes[at+2]===8&&[1,3].includes(components)&&length===8+3*components,'invalid_photo');
      requireApi(width>0&&height>0&&width<=1800&&height<=1800,'photo_dimensions');frame=true;
    }
    if(!(marker>=224&&marker<=239)&&marker!==254)parts.push(bytes.subarray(start,end));
    at=end;
    if(marker===218){
      requireApi(frame,'invalid_photo');scan=true;const entropyStart=at;
      while(at<bytes.length){
        if(bytes[at]!==255){at++;continue;}
        let next=at+1;while(bytes[next]===255)next++;
        if(bytes[next]===0||(bytes[next]>=208&&bytes[next]<=215)){at=next+1;continue;}
        break;
      }
      parts.push(bytes.subarray(entropyStart,at));
    }
  }
  requireApi(frame&&scan&&ended,'invalid_photo');
  const result=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let offset=0;
  for(const part of parts){result.set(part,offset);offset+=part.length;}return result;
}
export class Media {
  constructor(public db:DB){}
  limit(value:string|undefined,fallback:number,ceiling:number):number{const n=Number(value??fallback);return Number.isSafeInteger(n)&&n>0?Math.min(n,ceiling):fallback;}
  async budget(kind:'read'|'write'):Promise<void>{
    const month=new Date().toISOString().slice(0,7),bucket=`media:${kind}:${month}`;
    const max=kind==='read'?this.limit(this.db.env.SIGN_MEDIA_MONTHLY_READS,100000,100000):this.limit(this.db.env.SIGN_MEDIA_MONTHLY_WRITES,5000,5000);
    const changes=await this.db.run('INSERT INTO usage_budget(bucket,used) VALUES(?,1) ON CONFLICT(bucket) DO UPDATE SET used=used+1 WHERE used<?',bucket,max);
    requireApi(changes===1,'media_quota_exceeded',429);
  }
  async upload(uid:string,input:Row):Promise<Row>{
    await this.db.merchant(uid);requireApi(typeof input.data==='string','invalid_photo');
    requireApi(input.data.length<=Math.ceil(MAX_PHOTO*4/3)+100,'photo_too_large',413);
    let data=input.data;if(data.startsWith('data:')){requireApi(/^data:image\/jpeg;base64,/.test(data),'invalid_photo');data=data.slice(data.indexOf(',')+1);}
    let bytes:Uint8Array;try{const binary=atob(data);bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);}catch{throw new Problem('invalid_photo');}
    requireApi(bytes.length<=MAX_PHOTO,'photo_too_large',413);bytes=sanitizeJpeg(bytes);
    await this.budget('write');const pid=id(),time=now(),limit=this.limit(this.db.env.SIGN_MEDIA_MAX_BYTES,256*1024*1024,512*1024*1024);
    await this.db.atomic('SELECT COALESCE((SELECT used FROM usage_budget WHERE bucket=\'media:bytes\'),0)+?<=? AND (SELECT COUNT(*) FROM media_file WHERE owner_id=? AND created_at>?)<20',[bytes.length,limit,uid,time-DAY],[
      ["INSERT INTO usage_budget VALUES('media:bytes',?) ON CONFLICT(bucket) DO UPDATE SET used=used+excluded.used",bytes.length],
      ['INSERT INTO media_upload VALUES(?,?,?,?)',pid,uid,bytes.length,time],
      ["INSERT INTO media_file(id,owner_id,created_at,size_bytes,state) VALUES(?,?,?,?,'pending')",pid,uid,time,bytes.length],
    ],'media_quota_exceeded',429);
    try{
      await this.db.env.MEDIA.put(`media/${pid}.jpg`,bytes,{httpMetadata:{contentType:'image/jpeg',cacheControl:'private, no-store'}});
      await this.db.atomic('SELECT COUNT(*)=1 FROM media_file WHERE id=? AND owner_id=?',[pid,uid],[
        ["UPDATE media_file SET state='ready' WHERE id=?",pid],['DELETE FROM media_upload WHERE id=?',pid],
      ],'session_expired',401);
    }catch(error){
      await this.db.batch([
        ['INSERT OR IGNORE INTO media_deletion(id,created_at,size_bytes,not_before) VALUES(?,?,?,?)',pid,time,bytes.length,time+10*60000],
        ['DELETE FROM media_file WHERE id=?',pid],
      ]);
      if(error instanceof Problem)throw error;throw new Problem('media_unavailable',503);
    }
    return {photoId:pid,url:`/api/v1/media/${pid}`};
  }
  async get(pid:string,uid:string|null):Promise<Response>{
    requireApi(/^[0-9a-f-]{36}$/.test(pid),'not_found',404);
    const row=await this.db.one("SELECT owner_id FROM media_file WHERE id=? AND state='ready'",pid);
    const allowed=row.owner_id===uid||(uid!==null&&await this.db.isAdmin(uid))||(await this.db.rows("SELECT s.id FROM shop s JOIN app_user u ON u.id=s.owner_id WHERE s.photo_id=? AND s.status='approved' AND u.role='merchant'"+published(this.db.env),pid)).length>0;
    requireApi(allowed,'not_found',404);await this.budget('read');
    let file:R2ObjectBody|null;try{file=await this.db.env.MEDIA.get(`media/${pid}.jpg`);}catch{throw new Problem('media_unavailable',503);}
    requireApi(file,'media_unavailable',503);
    return new Response(file.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  async deleteAccount(uid:string):Promise<void>{
    await this.db.batch(await accountDeletionWrites(this.db,uid));
  }

  async drain():Promise<void>{
    const rows=await this.db.rows('SELECT * FROM media_deletion WHERE not_before<=? ORDER BY last_attempt_at,created_at,id LIMIT 10',now());
    for(const row of rows){
      try{
        await this.db.env.MEDIA.delete(`media/${row.id}.jpg`);
        await this.db.atomic('SELECT COUNT(*)=1 FROM media_deletion WHERE id=?',[row.id],[
          ["UPDATE usage_budget SET used=MAX(0,used-?) WHERE bucket='media:bytes'",row.size_bytes],
          ['DELETE FROM media_upload WHERE id=?',row.id],['DELETE FROM media_deletion WHERE id=?',row.id],
        ],'cleanup_already_done');
      }catch(error){if(!(error instanceof Problem&&error.code==='cleanup_already_done'))await this.db.run('UPDATE media_deletion SET last_attempt_at=? WHERE id=?',now(),row.id);}
    }
  }
}

export async function accountDeletionWrites(db:DB,uid:string):Promise<Statement[]> {
    const hash=await digest(uid),time=now();
    return [
      ['INSERT OR IGNORE INTO media_deletion(id,created_at,size_bytes,not_before) SELECT id,?,size_bytes,created_at+600000 FROM media_file WHERE owner_id=?',time,uid],
      ['INSERT OR IGNORE INTO media_deletion(id,created_at,size_bytes,not_before) SELECT id,?,size_bytes,created_at+600000 FROM media_upload WHERE owner_id=?',time,uid],
      ['DELETE FROM activity_event WHERE user_hash=?',hash],['DELETE FROM place_report WHERE reporter_hash=?',hash],['DELETE FROM app_user WHERE id=?',uid],
    ];
}
