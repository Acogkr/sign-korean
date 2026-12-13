import { DB, Problem, boolean, digest, equalSecret, id, json, now, object, requireApi, secret, type Env, type Row } from './core';
import { Auth, clearCookies, cookie, sessionCookies } from './auth';
import { Accounts, document } from './accounts';
import { Study } from './study';
import { Business } from './business';
import { Reviews } from './reviews';
import { Media } from './media';
import { Places } from './places';
import { Developer } from './developer';

export const routes = [
  'GET /health','GET /auth/config','GET /auth/csrf','POST /auth/native/challenge','POST /auth/web/challenge',
  'POST /auth/native/login','POST /auth/web/login','POST /auth/native/refresh','POST /auth/web/refresh','POST /auth/logout',
  'GET /me','PUT /me','DELETE /me','PUT /me/analytics','GET /terms/:kind','POST /consents/:kind',
  'GET /onboarding','PUT /onboarding','POST /onboarding/complete','GET /study/:installation','PUT /study','POST /learning/sync',
  'GET /developer/config','POST /developer/reset','GET /places/config','GET /places/search','GET /shops','GET /business/shops','POST /business/shops','PUT /business/shops/:sid','POST /business/shops/:sid/submit',
  'POST /business/photos','GET /media/:pid','GET /business/dashboard','POST /business/shops/:sid/campaigns',
  'POST /events','POST /placements','POST /reports','GET /shops/:sid/reviews','PUT /shops/:sid/reviews/mine','DELETE /shops/:sid/reviews/mine',
  'POST /reviews/:rid/report','GET /admin/reviews','POST /admin/reviews/:rid/moderate','GET /admin/reports','POST /admin/reports/:rid/resolve',
  'POST /admin/shops/:sid/suspend','GET /admin/shops','POST /admin/shops/:sid/review',
] as const;
export function parseCookies(request:Request):Record<string,string>{
  const result:Record<string,string>=Object.create(null);
  for(const part of (request.headers.get('Cookie')??'').split(';')){const at=part.indexOf('=');if(at>0){const key=part.slice(0,at).trim();requireApi(!(key in result),'invalid_cookie',400);result[key]=part.slice(at+1).trim();}}
  return result;
}
async function body(request:Request):Promise<Row>{
  const limit=new URL(request.url).pathname.endsWith('/business/photos')?1500000:600000;
  requireApi(Number(request.headers.get('Content-Length')??0)<=limit,'request_too_large',413);
  const reader=request.body?.getReader();if(!reader)return {};
  const chunks:Uint8Array[]=[];let total=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;requireApi(total<=limit,'request_too_large',413);chunks.push(value);}}
  catch(error){await reader.cancel();throw error;}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try{return object(JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(bytes)));}catch{throw new Problem('invalid_input');}
}
async function rateLimit(db:DB,request:Request,path:string):Promise<void>{
  // CF-Connecting-IP is set by Cloudflare. X-Forwarded-For is never trusted.
  const ip=db.env.SIGN_MODE==='local'?'local':request.headers.get('CF-Connecting-IP')??'unknown';
  const auth=/\/(login|refresh|challenge)$/.test(path),window=Math.floor(now()/60000),limit=auth?60:500,key=await digest(ip+(auth?'auth':'api'));
  const rows=await db.rows(`INSERT INTO request_limit VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET window_id=excluded.window_id,requests=CASE WHEN request_limit.window_id=excluded.window_id THEN request_limit.requests+1 ELSE 1 END RETURNING requests`,key,window);
  requireApi(rows[0].requests<=limit,'rate_limited',429);
}
function secureHeaders(headers:Headers):void{
  headers.set('X-Content-Type-Options','nosniff');headers.set('X-Frame-Options','DENY');headers.set('Referrer-Policy','no-referrer');
  headers.set('Cache-Control','no-store');headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
}
export async function api(request:Request,env:Env,ctx:ExecutionContext):Promise<Response>{
  const url=new URL(request.url),path=url.pathname.slice('/api/v1'.length),method=request.method,headers=new Headers(),secure=env.SIGN_MODE!=='local';secureHeaders(headers);if(secure)headers.set('Strict-Transport-Security','max-age=31536000');
  const origins=env.SIGN_ALLOWED_ORIGINS.split(',').map(s=>s.trim()).filter(Boolean),origin=request.headers.get('Origin');
  if(origin&&origins.includes(origin)){headers.set('Access-Control-Allow-Origin',origin);headers.set('Access-Control-Allow-Credentials','true');headers.set('Vary','Origin');}
  const db=new DB(env),auth=new Auth(db);let route='unmatched',status=200;const started=now();
  try{
    requireApi(!origin||origins.includes(origin),'origin_rejected',403);
    requireApi(!/[%;\\]|\/\//.test(url.pathname)&&!path.startsWith('/qa/')&&!path.startsWith('/internal/'),'not_found',404);
    if(method==='OPTIONS'){
      requireApi(origin&&origins.includes(origin),'origin_rejected',403);
      headers.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');headers.set('Access-Control-Allow-Headers','Content-Type, Authorization, X-XSRF-TOKEN, X-Account-ID');headers.set('Access-Control-Max-Age','600');status=204;return new Response(null,{status:204,headers});
    }
    let params:Row={};
    for(const entry of routes){const [verb,pattern]=entry.split(' ');if(verb!==method)continue;const keys=[...pattern.matchAll(/:([a-z]+)/g)].map(m=>m[1]);const match=path.match(new RegExp('^'+pattern.replace(/:[a-z]+/g,'([^/]+)')+'$'));if(match){route=entry;params=Object.fromEntries(keys.map((key,i)=>[key,match[i+1]]));break;}}
    requireApi(route!=='unmatched','not_found',404);
    // Health is cheap and does not consume a database write on every probe.
    if(route!=='GET /health')await rateLimit(db,request,path);
    const cookies=parseCookies(request),authorization=request.headers.get('Authorization'),bearer=authorization?.startsWith('Bearer ')?authorization.slice(7):null;
    const native=path.startsWith('/auth/native/'),write=['POST','PUT','DELETE','PATCH'].includes(method);
    if(native)requireApi(!cookies.SK_SESSION&&!cookies.SK_REFRESH,'native_cookie_forbidden',403);
    if(write){
      requireApi(request.headers.get('Content-Type')?.split(';')[0].trim()==='application/json','json_required',415);
      if(!bearer&&!native){requireApi(origin&&origins.includes(origin),'origin_rejected',403);requireApi((cookies.SK_XSRF??'').length>=32&&equalSecret(cookies.SK_XSRF??'',request.headers.get('X-XSRF-TOKEN')??''),'csrf_rejected',403);}
    }
    const token=bearer??cookies.SK_SESSION??'',skipAuth=/^\/auth\/(?:native|web)\/(login|refresh|challenge)$/.test(path)||path==='/auth/csrf';
    const uid=token&&!skipAuth?await auth.authenticate(token):null;
    const publicRead=method==='GET'&&(['/health','/auth/config','/shops'].includes(path)||path.startsWith('/terms/')||path.startsWith('/media/'));
    if(token&&!skipAuth&&!uid)requireApi(publicRead||path==='/auth/logout','session_expired',401);
    if(uid)requireApi(!request.headers.get('X-Account-ID')||request.headers.get('X-Account-ID')===uid,'session_changed',409);
    const user=()=>{requireApi(uid,'unauthorized',401);return uid;};
    const input=write?await body(request):{},accounts=new Accounts(db),business=new Business(db),reviews=new Reviews(db),media=new Media(db);
    let result:unknown;
    switch(route){
      case 'GET /health':result={status:'ok',version:'0.5.0',runtime:'cloudflare-workers'};break;
      case 'GET /auth/config':result=auth.config();break;
      case 'GET /auth/csrf':{const value=/^[A-Za-z0-9_-]{43}$/.test(cookies.SK_XSRF??'')?cookies.SK_XSRF:secret();cookie(headers,secure,'SK_XSRF',value,86400,'/api/v1',false);result={csrfToken:value};break;}
      case 'POST /auth/native/challenge':case 'POST /auth/web/challenge':result=await auth.challenge(input.provider);break;
      case 'POST /auth/native/login':result=await auth.login(input);break;
      case 'POST /auth/web/login':{const pair=await auth.login(input);sessionCookies(headers,secure,pair);result=pair.user;break;}
      case 'POST /auth/native/refresh':result=await auth.refresh(input.refreshToken);break;
      case 'POST /auth/web/refresh':{const pair=await auth.refresh(cookies.SK_REFRESH,request.headers.get('X-Account-ID'));sessionCookies(headers,secure,pair);result=pair.user;break;}
      case 'POST /auth/logout':await auth.logout(user(),boolean(input.all),token);clearCookies(headers,secure);result={ok:true};break;
      case 'GET /me':result=await db.user(user());break;
      case 'PUT /me':result=await accounts.profile(user(),input);break;
      case 'PUT /me/analytics':result=await accounts.analytics(user(),input);break;
      case 'DELETE /me':{const account=user();requireApi(input.confirmation==='DELETE','confirmation_required');await auth.fresh(account,token);await media.deleteAccount(account);clearCookies(headers,secure);result={ok:true};break;}
      case 'GET /terms/:kind':result=await document(params.kind,url.searchParams.get('language')??'en');break;
      case 'POST /consents/:kind':result=await accounts.consent(user(),params.kind,input);break;
      case 'GET /onboarding':result=await accounts.draft(user());break;
      case 'PUT /onboarding':result=await accounts.saveDraft(user(),input);break;
      case 'POST /onboarding/complete':result=await accounts.complete(user(),input);break;
      case 'GET /study/:installation':result=await accounts.study(user(),params.installation);break;
      case 'PUT /study':result=await accounts.studySave(user(),input);break;
      case 'POST /learning/sync':result=await new Study(db).sync(user(),input);break;
      case 'GET /shops':{const ids=url.searchParams.getAll('ids').flatMap(v=>v.split(',')).filter(Boolean);result=await business.publicShops(url.searchParams.get('after')??'',ids);break;}
      case 'GET /developer/config':result=await new Developer(db).config(user(),bearer??'');break;
      case 'POST /developer/reset':requireApi(bearer,'native_required',403);result=await new Developer(db).reset(user(),bearer,input);break;
      case 'GET /places/config':result=await new Places(db).config(user());break;
      case 'GET /places/search':result=await new Places(db).search(user(),url.searchParams.get('query'),Number(url.searchParams.get('page')??1));break;
      case 'GET /business/shops':result=await business.shops(user());break;
      case 'POST /business/shops':result=await business.save(user(),null,input);break;
      case 'PUT /business/shops/:sid':result=await business.save(user(),params.sid,input);break;
      case 'POST /business/shops/:sid/submit':result=await business.submit(user(),params.sid);break;
      case 'POST /business/photos':result=await media.upload(user(),input);break;
      case 'GET /media/:pid':result=await media.get(params.pid,uid);break;
      case 'GET /business/dashboard':result=await business.dashboard(user(),Number(url.searchParams.get('days')??30),url.searchParams.get('shopId')??'');break;
      case 'POST /business/shops/:sid/campaigns':result=await business.campaign(user(),params.sid,input);break;
      case 'POST /events':result=await business.event(user(),input);break;
      case 'POST /placements':result=await business.placement(user(),input);break;
      case 'POST /reports':result=await business.report(user(),input);break;
      case 'GET /shops/:sid/reviews':result=await reviews.list(user(),params.sid);break;
      case 'PUT /shops/:sid/reviews/mine':result=await reviews.save(user(),params.sid,input);break;
      case 'DELETE /shops/:sid/reviews/mine':result=await reviews.delete(user(),params.sid,input);break;
      case 'POST /reviews/:rid/report':result=await reviews.report(user(),params.rid);break;
      case 'GET /admin/reviews':result=await reviews.queue(user());break;
      case 'POST /admin/reviews/:rid/moderate':result=await reviews.moderate(user(),params.rid,input);break;
      case 'GET /admin/reports':result=await business.reports(user());break;
      case 'POST /admin/reports/:rid/resolve':result=await business.resolve(user(),params.rid);break;
      case 'POST /admin/shops/:sid/suspend':result=await business.suspend(user(),params.sid,input);break;
      case 'GET /admin/shops':await db.admin(user());result=await db.rows("SELECT * FROM shop WHERE status='pending' ORDER BY updated_at LIMIT 100");break;
      case 'POST /admin/shops/:sid/review':result=await business.review(user(),params.sid,input);break;
      default:throw new Problem('not_found',404);
    }
    if(result instanceof Response){status=result.status;const merged=new Headers(result.headers);headers.forEach((v,k)=>merged.set(k,v));return new Response(result.body,{status:result.status,headers:merged});}
    return json(result,200,headers);
  }catch(error){
    const known=error instanceof Problem,errorText=String(error);
    const conflict=!known&&/UNIQUE constraint failed|FOREIGN KEY constraint failed/.test(errorText);
    status=known?error.status:conflict?409:503;
    const code=known?error.code:conflict?'conflict':'service_unavailable';
    if(!known&&!conflict)console.error('api_failure',{route,code});
    if(status===429)headers.set('Retry-After','60');return json({error:code},status,headers);
  }finally{
    // No cookies, tokens, request bodies, email or raw client IP are logged.
    // Auth challenge floods cannot turn every rejected request into another D1 write.
    if(route!=='unmatched'&&route!=='GET /health'&&Math.random()<0.01)ctx.waitUntil(db.run('INSERT INTO request_log VALUES(?,?,?,?,?,?)',id(),route,method,status,now()-started,now()).catch(()=>{}));
  }
}
