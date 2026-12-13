// Separate entry point: never imported by the production Worker.
import worker from './index';
import { DB, BUSINESS, PRIVACY, clean, equalSecret, id, json, now, object, requireApi, type Env } from './api/core';
import { Auth, sessionCookies } from './api/auth';
type LocalEnv=Env&{SIGN_QA_KEY?:string};
export default {
  ...worker,
  async fetch(request:Request,env:LocalEnv,ctx:ExecutionContext):Promise<Response>{
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/v1/qa/'))return worker.fetch(request,env,ctx);
    try{
      requireApi(env.SIGN_MODE==='local'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname),'not_found',404);
      const key=env.SIGN_QA_KEY??'';requireApi(key.length>=32&&equalSecret(key,request.headers.get('X-QA-Key')??''),'not_found',404);
      requireApi(request.method==='POST','not_found',404);const input=object(await request.json()),db=new DB(env);
      const match=url.pathname.match(/^\/api\/v1\/qa\/shops\/([0-9a-f-]{36})\/example$/);
      if(match){const shop=await db.one('SELECT s.photo_id,u.email FROM shop s JOIN app_user u ON u.id=s.owner_id WHERE s.id=?',match[1]);requireApi(shop.email.endsWith('@qa.invalid'),'forbidden',403);requireApi(!input.photoKey||['seoul-andongjang','busan-naeho','seoul-ogada','seoul-yonggeumok','seoul-jinachun'].includes(input.photoKey));if(input.photoKey)requireApi(input.photoId===shop.photo_id,'invalid_photo');await db.run('UPDATE shop SET demo=TRUE,demo_photo_key=? WHERE id=?',input.photoKey??'',match[1]);return json({demo:true});}
      requireApi(url.pathname==='/api/v1/qa/login','not_found',404);
      const role=input.role??'learner',name=clean(input.identity??role,20,true);requireApi(['pending','learner','merchant','admin'].includes(role)&&/^[a-zA-Z0-9-]+$/.test(name));
      const email=`${name}@qa.invalid`;let uid=(await db.rows('SELECT id FROM app_user WHERE email=?',email))[0]?.id;
      if(!uid){uid=id();await db.run('INSERT INTO app_user(id,email,nickname,role,language,onboarding_complete,privacy_version,business_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)',uid,email,role==='merchant'?'간판 파트너':'Alex',role,role==='merchant'?'ko':['en','ja'].includes(input.language)?input.language:'en',role!=='pending',role!=='pending'?PRIVACY:'',role==='merchant'?BUSINESS:'',now());}
      const pair=await new Auth(db).issue(uid),headers=new Headers({'Cache-Control':'no-store'});if(input.surface==='web'){sessionCookies(headers,false,pair);return json(pair.user,200,headers);}return json(pair,200,headers);
    }catch{return json({error:'not_found'},404);}
  },
} satisfies ExportedHandler<LocalEnv>;
