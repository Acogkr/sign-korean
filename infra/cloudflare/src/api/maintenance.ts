import { DB, DAY, id, now, type Statement } from './core';
import { Media } from './media';

export async function maintain(db:DB):Promise<void>{
  const owner=id(),time=now();
  const acquired=await db.run("UPDATE job_lease SET owner=?,expires_at=? WHERE name='maintenance' AND expires_at<?",owner,time+300000,time);
  if(!acquired)return;
  const media=new Media(db);
  try{
    // Bounded deletes avoid a retention sweep monopolising the D1 database.
    const deletes:Statement[]=[
      ['DELETE FROM auth_challenge WHERE id IN(SELECT id FROM auth_challenge WHERE expires_at<? LIMIT 1000)',time],
      ['DELETE FROM session_family WHERE id IN(SELECT id FROM session_family WHERE expires_at<? LIMIT 100)',time],
      ['DELETE FROM access_session WHERE token_hash IN(SELECT token_hash FROM access_session WHERE expires_at<? LIMIT 1000)',time],
      ['DELETE FROM request_log WHERE id IN(SELECT id FROM request_log WHERE created_at<? LIMIT 1000)',time-30*DAY],
      ['DELETE FROM activity_event WHERE id IN(SELECT id FROM activity_event WHERE created_at<? LIMIT 1000)',time-90*DAY],
      ['DELETE FROM audit_event WHERE id IN(SELECT id FROM audit_event WHERE created_at<? LIMIT 1000)',time-90*DAY],
      ['DELETE FROM place_report WHERE id IN(SELECT id FROM place_report WHERE created_at<? LIMIT 1000)',time-90*DAY],
      ["UPDATE campaign SET status='expired' WHERE status='active' AND ends_at<?",time],
      ['DELETE FROM request_limit WHERE window_id<?',Math.floor(time/60000)-2],
    ];
    await db.batch(deletes);
    for(const user of await db.rows('SELECT id FROM app_user WHERE onboarding_complete=FALSE AND created_at<? LIMIT 10',time-7*DAY))await media.deleteAccount(user.id);
    await db.batch([
      ['INSERT OR IGNORE INTO media_deletion(id,created_at,size_bytes) SELECT id,?,size_bytes FROM media_upload WHERE created_at<? LIMIT 50',time,time-10*60000],
      ['INSERT OR IGNORE INTO media_deletion(id,created_at,size_bytes) SELECT m.id,?,m.size_bytes FROM media_file m WHERE m.created_at<? AND NOT EXISTS(SELECT 1 FROM shop s WHERE s.photo_id=m.id) LIMIT 50',time,time-DAY],
      ['DELETE FROM media_file WHERE id IN (SELECT id FROM media_deletion) AND NOT EXISTS(SELECT 1 FROM shop WHERE photo_id=media_file.id)'],
    ]);
    await media.drain();
  }finally{await db.run("UPDATE job_lease SET expires_at=0 WHERE name='maintenance' AND owner=?",owner);}
}
