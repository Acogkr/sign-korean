import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,readdir} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions,Response as MFResponse} from 'miniflare';
import {generateKeyPair,exportJWK,SignJWT,createLocalJWKSet} from 'jose';
import sharp from 'sharp';

const root=fileURLToPath(new URL('..',import.meta.url)),out=path.resolve(root,'../../work/workers-tests');
const origin='https://sign.example',clientId='test-client.apps.googleusercontent.com',androidClient='test-android.apps.googleusercontent.com';
let mf,env,db,Auth,Accounts,Study,Media,maintain,verifyGoogle,sanitizeJpeg,kakaoPlaces,routes,PRIVACY,BUSINESS,keys,pub,jpeg;
const covered=new Set();
before(async()=>{
  await mkdir(out,{recursive:true});
  await build({entryPoints:[path.join(root,'src/index.ts')],outfile:path.join(out,'worker.mjs'),bundle:true,format:'esm',platform:'browser',target:'es2022'});
  await build({stdin:{contents:`export * from './src/api/core';export * from './src/api/auth';export * from './src/api/accounts';export * from './src/api/study';export * from './src/api/media';export * from './src/api/maintenance';export * from './src/api/places';export {routes} from './src/api/router';`,resolveDir:root},outfile:path.join(out,'helpers.mjs'),bundle:true,format:'esm',platform:'node',target:'es2022'});
  const helpers=await import(pathToFileURL(path.join(out,'helpers.mjs')));
  ({Auth,Accounts,Study,Media,maintain,verifyGoogle,sanitizeJpeg,kakaoPlaces,routes,PRIVACY,BUSINESS}=helpers);
  keys=await generateKeyPair('RS256',{extractable:true});pub={...await exportJWK(keys.publicKey),kid:'test-key',alg:'RS256',use:'sig'};
  mf=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:path.join(out,'worker.mjs'),modulesRoot:out,compatibilityDate:'2026-10-30',d1Databases:['DB'],r2Buckets:['MEDIA'],
    bindings:{SIGN_MODE:'production',SIGN_ALLOWED_ORIGINS:origin,SIGN_GOOGLE_CLIENT_IDS:clientId,SIGN_GOOGLE_ANDROID_CLIENT_IDS:androidClient,SIGN_ADMIN_GOOGLE_SUBJECTS:'admin-subject',SIGN_DEVELOPER_GOOGLE_SUBJECTS:'developer-reset,developer-expired,developer-race'},
    serviceBindings:{ASSETS:()=>new MFResponse('<html>test</html>',{headers:{'Content-Type':'text/html'}})},
    outboundService:request=>new URL(request.url).hostname==='www.googleapis.com'?new MFResponse(JSON.stringify({keys:[pub]}),{headers:{'Content-Type':'application/json','Cache-Control':'max-age=3600'}}):new MFResponse('blocked', {status:503}),
  }));
  env=await mf.getBindings();db=new helpers.DB(env);
  for(const name of (await readdir(path.join(root,'migrations'))).filter(n=>n.endsWith('.sql')).sort()){
    const source=(await readFile(path.join(root,'migrations',name),'utf8')).replace(/^--.*$/gm,'');
    await env.DB.batch(source.split(';').map(s=>s.trim()).filter(Boolean).map(s=>env.DB.prepare(s)));
  }
  jpeg=await sharp({create:{width:64,height:48,channels:3,background:{r:52,g:83,b:71}}}).jpeg().toBuffer();
});
after(async()=>{if(mf)await mf.dispose();const missing=(routes??[]).filter(route=>{const pattern=new RegExp('^'+route.replace(/:[a-z]+/g,'[^/]+')+'$');return ![...covered].some(value=>pattern.test(value));});console.log('API route contracts exercised:',routes.length-missing.length,'/',routes.length);assert.deepEqual(missing,[],'Unexercised API routes');});
async function req(route,{method='GET',token,body,headers={}}={}){
  covered.add(method+' '+route.split('?')[0]);
  const r=await mf.dispatchFetch(origin+'/api/v1'+route,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
  const type=r.headers.get('Content-Type')??'';
  return {status:r.status,headers:r.headers,data:type.includes('application/json')?await r.json():new Uint8Array(await r.arrayBuffer())};
}
async function actor(role='learner',opts={}){
  const uid=crypto.randomUUID(),email=uid+'@test.invalid';
  await db.run('INSERT INTO app_user(id,email,nickname,role,language,onboarding_complete,privacy_version,business_version,analytics_consent,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',uid,email,'Test',role,role==='merchant'?'ko':opts.language??'en',role!=='pending',role!=='pending'?PRIVACY:'',role==='merchant'?BUSINESS:'',opts.analytics??false,Date.now());
  if(opts.admin)await db.run('INSERT INTO identity_link VALUES(?,?,?)','google','admin-subject',uid);
  return {uid,...await new Auth(db).issue(uid)};
}
async function jwt(nonce,overrides={}){
  return new SignJWT({nonce,email:'login@test.invalid',email_verified:true,...overrides}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setIssuer('https://accounts.google.com').setAudience(clientId).setSubject(overrides.sub??'google-subject').setIssuedAt().setExpirationTime('5m').sign(keys.privateKey);
}
const shopInput={name:'간판 식당',city:'평택',address:'평택시 시험로 1',wordId:'A',descriptionKo:'국수와 만두를 판매합니다.',descriptionEn:'Noodles and dumplings.',descriptionJa:'麺料理と餃子のお店です。',signText:'간판 식당',signMeaningEn:'Sign restaurant',signMeaningJa:'看板食堂',offeringsKo:'국수 · 만두',offeringsEn:'Noodles · dumplings',offeringsJa:'麺料理・餃子',rightsConfirmed:true,menuItems:[{nameKo:'잔치국수',nameEn:'Noodle soup',nameJa:'温かい麺',priceKrw:7000,available:true}]};
let admin;
async function fixtureShop(){
  const merchant=await actor('merchant');
  const photo=await req('/business/photos',{method:'POST',token:merchant.accessToken,body:{data:jpeg.toString('base64')}});assert.equal(photo.status,200,JSON.stringify(photo.data));
  const created=await req('/business/shops',{method:'POST',token:merchant.accessToken,body:{...shopInput,photoId:photo.data.photoId}});assert.equal(created.status,200,JSON.stringify(created.data));
  return {merchant,shop:created.data,photo:photo.data};
}
async function approve(f){
  if(!admin)admin=await actor('learner',{admin:true});
  const submitted=await req(`/business/shops/${f.shop.id}/submit`,{method:'POST',token:f.merchant.accessToken,body:{}});assert.equal(submitted.status,200);
  const approved=await req(`/admin/shops/${f.shop.id}/review`,{method:'POST',token:admin.accessToken,body:{approved:true,contentChecked:true,note:'실제 정보와 사진 권리 및 번역을 확인했습니다.',revision:submitted.data.revision}});assert.equal(approved.status,200,JSON.stringify(approved.data));f.shop=approved.data;return f;
}
test('Workers health and disabled Apple configuration',async()=>{
  const health=await req('/health');assert.equal(health.status,200);assert.equal(health.data.runtime,'cloudflare-workers');
  const config=await req('/auth/config');assert.equal(config.data.googleEnabled,true);assert.equal(config.data.appleEnabled,false);assert.equal(config.data.paymentsEnabled,false);
});
test('public legal pages match consent documents without requiring a session',async()=>{
  for(const language of ['en','ja','ko']){
    const page=await mf.dispatchFetch(origin+'/privacy?language='+language),html=await page.text();
    assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/text\/html/);
    assert.match(html,new RegExp('<html lang="'+language+'">'));
    const doc=(await req('/terms/privacy?language='+language)).data;
    assert(html.includes(doc.version));for(const section of doc.sections)assert(html.includes(section.body));
    assert.equal(page.headers.get('set-cookie'),null);assert.equal(page.headers.get('cache-control'),'no-store');
    assert.equal(page.headers.get('cross-origin-opener-policy'),'same-origin-allow-popups');
  }
  const business=await mf.dispatchFetch(origin+'/business-terms?language=en');assert.match(await business.text(),/<html lang="ko">/);
  const malformed=await mf.dispatchFetch(origin+'/privacy?language=%3Cscript%3E');const html=await malformed.text();assert.match(html,/<html lang="en">/);assert(!html.includes('<script>'));
  const head=await mf.dispatchFetch(origin+'/privacy',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  assert.equal((await mf.dispatchFetch(origin+'/privacy',{method:'POST'})).status,405);
});
test('production rejects QA, internal, malformed and unauthorised routes',async()=>{
  for(const route of ['/qa/login','/internal/ready','//business/shops','/business%2fshops'])assert.equal((await req(route)).status,404);
  assert.equal((await req('/business/shops')).status,401);
  assert.equal((await req('/me',{headers:{Origin:'https://evil.example'}})).status,403);
  assert.equal((await mf.dispatchFetch(origin+'/actuator/health')).status,404);
});
test('Google signed identity is bound to a one-use challenge nonce',async()=>{
  const challenge=await req('/auth/native/challenge',{method:'POST',body:{provider:'google'}});assert.equal(challenge.status,200);
  const login=await req('/auth/native/login',{method:'POST',body:{challengeId:challenge.data.challengeId,idToken:await jwt(challenge.data.nonce)}});assert.equal(login.status,200,JSON.stringify(login.data));assert.equal(login.data.user.role,'pending');
  const replay=await req('/auth/native/login',{method:'POST',body:{challengeId:challenge.data.challengeId,idToken:await jwt(challenge.data.nonce)}});assert.equal(replay.status,401);
  const c=await req('/auth/native/challenge',{method:'POST',body:{}});
  assert.equal((await req('/auth/native/login',{method:'POST',body:{challengeId:c.data.challengeId,idToken:await jwt('wrong')}})).data.error,'invalid_nonce');
  assert.equal((await req('/auth/native/challenge',{method:'POST',body:{provider:'apple'}})).status,503);
});
test('JWT verifier rejects issuer, audience, algorithm, expiry and missing nonce',async()=>{
  const resolver=createLocalJWKSet({keys:[pub]});
  for(const variant of ['issuer','audience','expired','nonce','future']){
    let s=new SignJWT(variant==='nonce'?{}:{nonce:'n'}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setSubject('s').setIssuer(variant==='issuer'?'https://evil.example':'https://accounts.google.com').setAudience(variant==='audience'?'attacker':clientId).setIssuedAt(variant==='future'?Math.floor(Date.now()/1000)+120:undefined).setExpirationTime(variant==='expired'?'0s':'5m');
    await assert.rejects(verifyGoogle(await s.sign(keys.privateKey),[clientId],resolver));
  }
  const forged=new SignJWT({nonce:'n'}).setProtectedHeader({alg:'HS256'}).setIssuer('https://accounts.google.com').setAudience(clientId).setSubject('s').setIssuedAt().setExpirationTime('5m');
  await assert.rejects(verifyGoogle(await forged.sign(new Uint8Array(32)),[clientId],resolver));
});
test('Android presenter is accepted only with the web audience and registered Android client',async()=>{
  const resolver=createLocalJWKSet({keys:[pub]});
  const valid=await jwt('n',{azp:androidClient});
  assert.equal((await verifyGoogle(valid,[clientId],resolver,[clientId,androidClient])).azp,androidClient);
  await assert.rejects(verifyGoogle(valid,[clientId],resolver));
  await assert.rejects(verifyGoogle(await jwt('n',{azp:'unknown-client'}),[clientId],resolver,[clientId,androidClient]));
  const wrongAudience=await new SignJWT({nonce:'n',azp:androidClient}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setIssuer('https://accounts.google.com').setAudience(androidClient).setSubject('s').setIssuedAt().setExpirationTime('5m').sign(keys.privateKey);
  await assert.rejects(verifyGoogle(wrongAudience,[clientId],resolver,[clientId,androidClient]));
  const challenge=await req('/auth/native/challenge',{method:'POST',body:{provider:'google'}});
  const login=await req('/auth/native/login',{method:'POST',body:{challengeId:challenge.data.challengeId,idToken:await jwt(challenge.data.nonce,{azp:androidClient,sub:'android-cloud-test',email:'android-cloud@test.invalid'})}});
  assert.equal(login.status,200,JSON.stringify(login.data));assert(login.data.accessToken);
});
test('private Android downloads enforce expiring tickets, object scope and byte ranges',async()=>{
  const hash=async text=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))).toString('hex');
  const token='1'.repeat(64),base=origin+'/install/'+token,bytes='test-apk-bytes',sha256=await hash(bytes);
  const ticketKey='android-distribution/tickets/'+await hash(token)+'.json';
  const ticket={expiresAt:Date.now()+3600000,key:'android-distribution/apks/'+sha256+'.apk',sha256,bytes:bytes.length,version:'0.4.0-cloud'};
  await env.MEDIA.put(ticket.key,bytes);await env.MEDIA.put(ticketKey,JSON.stringify(ticket));
  const page=await mf.dispatchFetch(base);assert.equal(page.status,200);assert.match(await page.text(),/Sign Korean Test/);assert.equal(page.headers.get('referrer-policy'),'no-referrer');assert.equal(page.headers.get('cache-control'),'private, no-store');
  const apk=await mf.dispatchFetch(base+'/app.apk');assert.equal(apk.status,200);assert.equal(await apk.text(),bytes);assert.match(apk.headers.get('content-disposition'),/attachment/);assert.equal(apk.headers.get('content-type'),'application/vnd.android.package-archive');
  const head=await mf.dispatchFetch(base+'/app.apk',{method:'HEAD'});assert.equal(await head.text(),'');assert.equal(head.headers.get('content-length'),String(bytes.length));
  const range=await mf.dispatchFetch(base+'/app.apk',{headers:{Range:'bytes=2-5'}});assert.equal(range.status,206);assert.equal(await range.text(),bytes.slice(2,6));assert.equal(range.headers.get('content-range'),`bytes 2-5/${bytes.length}`);
  const suffix=await mf.dispatchFetch(base+'/app.apk',{headers:{Range:'bytes=-3'}});assert.equal(suffix.status,206);assert.equal(await suffix.text(),bytes.slice(-3));
  for(const value of ['bytes=999-','bytes=5-2','bytes=0-1,3-4','bytes=-0','bytes=-'])assert.equal((await mf.dispatchFetch(base+'/app.apk',{headers:{Range:value}})).status,416,value);
  const changed=await mf.dispatchFetch(base+'/app.apk',{headers:{Range:'bytes=0-1','If-Range':'"wrong"'}});assert.equal(changed.status,200);assert.equal(await changed.text(),bytes);
  assert.equal((await mf.dispatchFetch(base,{method:'POST'})).status,405);
  for(const pathname of ['/install','/install/not-a-token','/install/'+'2'.repeat(64),'/install/'+token+'/private.jpg'])assert.equal((await mf.dispatchFetch(origin+pathname)).status,404);
  for(const override of [{expiresAt:Date.now()-1},{key:'private-shop-photo'},{bytes:999},{version:'<script>'}]){
    await env.MEDIA.put(ticketKey,JSON.stringify({...ticket,...override}));
    assert.equal((await mf.dispatchFetch(base+'/app.apk')).status,404,JSON.stringify(override));
  }
  await env.MEDIA.put(ticketKey,'null');assert.equal((await mf.dispatchFetch(base)).status,404);
  await env.MEDIA.delete([ticketKey,ticket.key]);
});
test('native auth refuses browser session cookies',async()=>{
  assert.equal((await req('/auth/native/challenge',{method:'POST',body:{},headers:{Cookie:'SK_SESSION=someone'}})).data.error,'native_cookie_forbidden');
});
test('web CSRF, secure HttpOnly cookies and expected-account guard',async()=>{
  const csrf=await req('/auth/csrf');assert.match(csrf.headers.get('Set-Cookie'),/Secure/);
  const h={Origin:origin,Cookie:'SK_XSRF='+csrf.data.csrfToken,'X-XSRF-TOKEN':csrf.data.csrfToken};
  assert.equal((await req('/auth/web/challenge',{method:'POST',body:{},headers:{Origin:origin}})).data.error,'csrf_rejected');
  const c=await req('/auth/web/challenge',{method:'POST',body:{},headers:h});
  const login=await req('/auth/web/login',{method:'POST',body:{challengeId:c.data.challengeId,idToken:await jwt(c.data.nonce,{sub:'web-google-subject',email:'web@test.invalid'})},headers:h});assert.equal(login.status,200,JSON.stringify(login.data));
  const cookies=login.headers.getSetCookie();assert(cookies.some(v=>v.startsWith('SK_SESSION=')&&v.includes('HttpOnly')&&v.includes('Secure')));assert(!('accessToken' in login.data));
  const session=cookies.map(v=>v.split(';')[0]).join('; '),me=await req('/me',{headers:{Cookie:session}});assert.equal(me.data.id,login.data.id);
  assert.equal((await req('/me',{headers:{Cookie:session,'X-Account-ID':'different'}})).status,409);
  const refreshed=await req('/auth/web/refresh',{method:'POST',body:{},headers:{...h,Cookie:h.Cookie+'; '+session,'X-Account-ID':login.data.id}});assert.equal(refreshed.status,200);
});
test('refresh reuse revokes its family; independent devices remain active',async()=>{
  const a=await actor(),b=await new Auth(db).issue(a.uid);
  const first=await req('/auth/native/refresh',{method:'POST',body:{refreshToken:a.refreshToken}});assert.equal(first.status,200);
  assert.equal((await req('/auth/native/refresh',{method:'POST',body:{refreshToken:a.refreshToken}})).status,401);
  assert.equal((await req('/me',{token:first.data.accessToken})).status,401);assert.equal((await req('/me',{token:b.accessToken})).status,200);
});
test('simultaneous refresh cannot issue two valid descendant sessions',async()=>{
  const a=await actor(),results=await Promise.all([1,2].map(()=>req('/auth/native/refresh',{method:'POST',body:{refreshToken:a.refreshToken}})));
  assert.equal(results.filter(r=>r.status===200).length,1);const success=results.find(r=>r.status===200);assert.equal((await req('/me',{token:success.data.accessToken})).status,401);
});
test('privacy documents localise and forged acceptance is rejected',async()=>{
  const a=await actor('pending');for(const language of ['en','ja','ko']){const d=await req('/terms/privacy?language='+language);assert.equal(d.data.language,language);assert.equal(d.data.documentHash.length,64);}
  const biz=await req('/terms/business?language=en');assert.equal(biz.data.language,'ko');
  assert.equal((await req('/consents/privacy',{method:'POST',token:a.accessToken,body:{accepted:true,version:PRIVACY,documentHash:'fake'}})).data.error,'terms_changed');
});
test('registration resumes, enforces revisions and creates a Korean merchant once',async()=>{
  const a=await actor('pending'),token=a.accessToken;
  const privacy=(await req('/terms/privacy?language=ja')).data;
  assert.equal((await req('/onboarding',{method:'PUT',token,body:{revision:0,draft:{}}})).status,403);
  await req('/consents/privacy',{method:'POST',token,body:{...privacy,accepted:true,analytics:false}});
  const draft={role:'merchant',nickname:'간판 사장',languagePreference:'ja',name:'가게',city:'평택',address:'평택시',wordId:'A',step:3};
  const saved=await req('/onboarding',{method:'PUT',token,body:{revision:0,draft}});assert.equal(saved.data.revision,1);
  assert.deepEqual((await req('/onboarding',{token})).data.draft,draft);
  assert.equal((await req('/onboarding',{method:'PUT',token,body:{revision:0,draft}})).status,409);
  assert.equal((await req('/onboarding/complete',{method:'POST',token,body:{revision:1}})).data.error,'business_consent_required');
  const terms=(await req('/terms/business')).data;await req('/consents/business',{method:'POST',token,body:{...terms,accepted:true}});
  const finished=await req('/onboarding/complete',{method:'POST',token,body:{revision:1}});assert.equal(finished.status,200,JSON.stringify(finished.data));assert.equal(finished.data.languagePreference,'ko');
  assert.equal((await req('/business/shops',{token})).data.length,1);assert.equal((await req('/onboarding/complete',{method:'POST',token,body:{revision:1}})).status,409);
});
test('concurrent draft writes return a conflict without losing the winning data',async()=>{
  const a=await actor('pending');await db.run('UPDATE app_user SET privacy_version=? WHERE id=?',PRIVACY,a.uid);
  const results=await Promise.all(['Alice','Bob'].map(nickname=>req('/onboarding',{method:'PUT',token:a.accessToken,body:{revision:0,draft:{nickname}}})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);const state=(await req('/onboarding',{token:a.accessToken})).data;assert.equal(state.revision,1);assert.equal(state.draft.nickname,results.find(r=>r.status===200).data.draft.nickname);
});
test('profile changes enforce role and revision',async()=>{
  const a=await actor();let r=await req('/me',{method:'PUT',token:a.accessToken,body:{nickname:'旅行者',languagePreference:'ja',profileRevision:0}});assert.equal(r.data.languagePreference,'ja');
  const korean=await req('/me',{method:'PUT',token:a.accessToken,body:{nickname:'x',languagePreference:'ko',profileRevision:1}});assert.equal(korean.status,200);assert.equal(korean.data.role,'learner');assert.equal(korean.data.languagePreference,'en');
  assert.equal((await req('/me',{method:'PUT',token:a.accessToken,body:{nickname:'x',languagePreference:'fr',profileRevision:2}})).status,400);
  assert.equal((await req('/me',{method:'PUT',token:a.accessToken,body:{nickname:'x',languagePreference:'en',profileRevision:0}})).status,409);
});
test('study snapshots validate state, actual dates and revisions',async()=>{
  const a=await actor(),token=a.accessToken,state={progress:{sign:{level:1,due:Date.now(),seen:1}},daily:{'2026-10-30':{studied:1,known:1,reviewed:0}},saved:[],hidden:[]};
  assert.equal((await req('/study/installation-test',{token})).data.revision,0);
  assert.equal((await req('/study',{method:'PUT',token,body:{installationId:'installation-test',revision:0,state}})).status,200);
  assert.equal((await req('/study',{method:'PUT',token,body:{installationId:'installation-test',revision:0,state}})).status,409);
  const invalid={...state,daily:{'2026-02-30':{studied:1,known:2,reviewed:0}}};assert.equal((await req('/study',{method:'PUT',token,body:{installationId:'installation-test',revision:1,state:invalid}})).status,400);
});
const operation=(target='sign',at=Date.now(),extra={})=>({id:crypto.randomUUID(),kind:'answer',photoKey:'',target,at,day:new Date(at).toISOString().slice(0,10),value:true,...extra});
test('study sync is idempotent across simultaneous requests and devices',async()=>{
  const a=await actor(),op=operation(),payload={installationId:'installation-one',operations:[op]};
  const results=await Promise.all([1,2].map(()=>req('/learning/sync',{method:'POST',token:a.accessToken,body:payload})));assert(results.every(r=>r.status===200),JSON.stringify(results));
  let state=(await req('/learning/sync',{method:'POST',token:a.accessToken,body:{installationId:'installation-two'}})).data.state;assert.equal(state.progress.sign.seen,1);assert.equal(state.daily[op.day].studied,1);
  const altered=await req('/learning/sync',{method:'POST',token:a.accessToken,body:{...payload,operations:[{...op,target:'different'}]}});assert.equal(altered.data.error,'operation_conflict');
});
test('delayed offline checks use event time, hints and six-hour promotion rule',async()=>{
  const a=await actor(),start=Date.now()-3*86400000,first=operation('sign',start),later=operation('sign',start+2*86400000,{kind:'check',photoKey:'photo-key'});
  const call=operations=>req('/learning/sync',{method:'POST',token:a.accessToken,body:{installationId:'installation-one',operations}});
  await call([first]);let r=await call([later]);assert.equal(r.data.state.daily[later.day].checked,1);
  const middle=operation('sign',later.at-1000);r=await call([middle]);assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.state.daily[later.day].checked,0);assert.equal(r.data.state.progress.sign.seen,3);
  r=await call([operation('sign',later.at+1000,{hinted:true})]);assert.equal(r.data.state.progress.sign.level,1);
});
test('legacy import does not count twice or resurrect an unsaved shop',async()=>{
  const a=await actor(),legacy={progress:{sign:{level:2,due:100,seen:2}},daily:{'2026-10-01':{studied:2,known:2,reviewed:1}},saved:['shop'],hidden:[]};
  const call=(extra={})=>req('/learning/sync',{method:'POST',token:a.accessToken,body:{installationId:'installation-one',legacy,...extra}});
  await call();await call({operations:[operation('shop',Date.now(),{kind:'saved',value:false})]});const r=await call();assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.state.progress.sign.seen,2);assert.deepEqual(r.data.state.saved,[]);
});
test('JPEG upload strips metadata, rejects invalid framing and limits bytes',async()=>{
  const a=await actor('merchant'),metadata=Buffer.from('GPS-PRIVATE'),segment=Buffer.concat([Buffer.from([255,225,0,metadata.length+2]),metadata]),withExif=Buffer.concat([jpeg.subarray(0,2),segment,jpeg.subarray(2)]);
  const r=await req('/business/photos',{method:'POST',token:a.accessToken,body:{data:withExif.toString('base64')}});assert.equal(r.status,200,JSON.stringify(r.data));
  const media=await req('/media/'+r.data.photoId,{token:a.accessToken});assert.equal(media.status,200);assert(!Buffer.from(media.data).includes(metadata));
  assert.equal((await req('/business/photos',{method:'POST',token:a.accessToken,body:{data:btoa('<svg/>')}})).data.error,'invalid_photo');
  assert.throws(()=>sanitizeJpeg(jpeg.subarray(0,jpeg.length-2)));
  const huge=await sharp({create:{width:1801,height:1,channels:3,background:'white'}}).jpeg().toBuffer();assert.throws(()=>sanitizeJpeg(huge),/photo_dimensions/);
});
test('draft photos are private; approved photos become public without owner metadata',async()=>{
  const f=await fixtureShop(),other=await actor('merchant');
  assert.equal((await req('/media/'+f.photo.photoId)).status,404);assert.equal((await req('/media/'+f.photo.photoId,{token:other.accessToken})).status,404);
  await approve(f);assert.equal((await req('/media/'+f.photo.photoId)).status,200);
  const publicShop=(await req('/shops?ids='+f.shop.id)).data[0];assert.equal(publicShop.name,shopInput.name);assert.equal(publicShop.menu_items[0].priceKrw,7000);assert(!('owner_id' in publicShop));assert(!('publication_verification_note' in publicShop));assert.match(publicShop.learning_id,/^shop:/);
});
test('shop ownership, HTTPS links, review checks and stale revisions are enforced',async()=>{
  const f=await fixtureShop(),other=await actor('merchant');
  assert.equal((await req('/business/shops/'+f.shop.id,{method:'PUT',token:other.accessToken,body:{...shopInput,revision:0}})).status,404);
  assert.equal((await req('/business/shops',{method:'POST',token:other.accessToken,body:{...shopInput,photoId:f.photo.photoId}})).data.error,'invalid_photo');
  assert.equal((await req('/business/shops',{method:'POST',token:other.accessToken,body:{...shopInput,website:'javascript:alert(1)'}})).data.error,'https_required');
  const s=await req('/business/shops/'+f.shop.id+'/submit',{method:'POST',token:f.merchant.accessToken,body:{}});
  assert.equal((await req('/admin/shops/'+f.shop.id+'/review',{method:'POST',token:admin.accessToken,body:{approved:true,revision:s.data.revision}})).data.error,'publication_verification_required');
  const before=(await req('/business/shops',{token:f.merchant.accessToken})).data[0];assert.equal(before.status,'pending');
});
test('editing a published shop removes public access and pauses campaigns',async()=>{
  const f=await approve(await fixtureShop());
  const r=await req('/business/shops/'+f.shop.id,{method:'PUT',token:f.merchant.accessToken,body:{...shopInput,name:'새 이름',photoId:f.photo.photoId,revision:f.shop.revision}});assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.status,'draft');assert.equal(r.data.publication_verified_at,null);
  assert.equal((await req('/shops?ids='+f.shop.id)).data.length,0);assert.equal((await req('/media/'+f.photo.photoId)).status,404);
});
test('analytics consent, qualified exposure deduplication and Korean dates',async()=>{
  const f=await approve(await fixtureShop()),a=await actor(),token=a.accessToken,sign=(await req('/shops?ids='+f.shop.id)).data[0];
  const event={id:crypto.randomUUID(),shopId:f.shop.id,kind:'impression',source:'study_organic',signId:sign.learning_id,sessionId:'session-one',surface:'new',visibleMs:2500};
  assert.equal((await req('/events',{method:'POST',token,body:event})).data.recorded,false);
  await req('/me/analytics',{method:'PUT',token,body:{enabled:true}});
  const races=await Promise.all([1,2].map(()=>req('/events',{method:'POST',token,body:{...event,id:crypto.randomUUID()}})));assert.equal(races.filter(r=>r.data.recorded).length,1);
  await req('/events',{method:'POST',token,body:{...event,id:crypto.randomUUID(),kind:'menu',surface:'detail'}});
  const dash=await req('/business/dashboard?days=7&shopId='+f.shop.id,{token:f.merchant.accessToken});assert.equal(dash.status,200,JSON.stringify(dash.data));assert.equal(dash.data.qualifiedImpressions,1);assert.equal(dash.data.uniqueReach,1);assert.equal(dash.data.totals.menu,1);assert.equal(dash.data.daily.length,7);assert.equal(dash.data.timezone,'Asia/Seoul');assert(!JSON.stringify(dash.data).includes(a.uid));
  await req('/me/analytics',{method:'PUT',token,body:{enabled:false}});assert.equal((await req('/business/dashboard?shopId='+f.shop.id,{token:f.merchant.accessToken})).data.uniqueReach,0);
});
test('business dashboard and administrator queues enforce account permissions',async()=>{
  const learner=await actor(),merchant=await actor('merchant');
  assert.equal((await req('/business/dashboard',{token:learner.accessToken})).status,403);assert.equal((await req('/admin/shops',{token:merchant.accessToken})).status,403);
  assert.equal((await req('/admin/shops',{token:admin.accessToken})).status,200);assert.equal((await req('/admin/reports',{token:admin.accessToken})).status,200);
});
test('reviews require disclosure and moderation; edits and deletes use stable IDs',async()=>{
  const f=await approve(await fixtureShop()),a=await actor(),token=a.accessToken,route='/shops/'+f.shop.id+'/reviews/mine';
  const input={rating:5,body:'Very helpful menu.',language:'en',noticeAccepted:true,revision:0};
  assert.equal((await req(route,{method:'PUT',token,body:{...input,noticeAccepted:false}})).data.error,'review_notice_required');
  let r=await req(route,{method:'PUT',token,body:input});assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.count,0);const mine=r.data.mine;
  assert.equal((await req('/admin/reviews',{token:admin.accessToken})).status,200);
  assert.equal((await req('/admin/reviews/'+mine.id+'/moderate',{method:'POST',token:admin.accessToken,body:{approved:true,revision:mine.revision,note:''}})).status,200);
  r=await req('/shops/'+f.shop.id+'/reviews',{token});assert.equal(r.data.count,1);assert(!('user_id' in r.data.items[0]));
  assert.equal((await req('/reviews/'+mine.id+'/report',{method:'POST',token,body:{}})).status,200);
  r=await req(route,{method:'PUT',token,body:{...input,body:'Updated after reading.',reviewId:mine.id,revision:1}});assert.equal(r.data.count,0);assert.equal(r.data.mine.status,'pending');
  assert.equal((await req(route,{method:'DELETE',token,body:{reviewId:mine.id,revision:1}})).status,409);
  assert.equal((await req(route,{method:'DELETE',token,body:{reviewId:mine.id,revision:2}})).status,200);
});
test('reports can be resolved and approved shops suspended by admins only',async()=>{
  const f=await approve(await fixtureShop()),a=await actor();
  assert.equal((await req('/reports',{method:'POST',token:a.accessToken,body:{shopId:f.shop.id,reason:'incorrect',note:'Location changed'}})).status,200);
  const report=(await req('/admin/reports',{token:admin.accessToken})).data.find(r=>r.shop_id===f.shop.id);
  assert.equal((await req('/admin/reports/'+report.id+'/resolve',{method:'POST',token:admin.accessToken,body:{}})).status,200);
  assert.equal((await req('/admin/shops/'+f.shop.id+'/suspend',{method:'POST',token:admin.accessToken,body:{approved:false,revision:f.shop.revision,note:'주소 재확인이 필요합니다.'}})).status,200);
  assert.equal((await req('/shops?ids='+f.shop.id)).data.length,0);
});
test('paid campaign purchase stays disabled; opted-out learners receive no placement',async()=>{
  const f=await approve(await fixtureShop()),a=await actor();
  assert.equal((await req('/business/shops/'+f.shop.id+'/campaigns',{method:'POST',token:f.merchant.accessToken,body:{product:'priority_7_days'}})).data.error,'payments_not_configured');
  assert.deepEqual((await req('/placements',{method:'POST',token:a.accessToken,body:{sessionId:'session-one',newWordIds:['A','B','C','D','E']}})).data,{});
});
test('demo and unverified historic approvals never appear in production',async()=>{
  const f=await approve(await fixtureShop());await db.run('UPDATE shop SET demo=TRUE WHERE id=?',f.shop.id);assert.deepEqual((await req('/shops?ids='+f.shop.id)).data,[]);assert.equal((await req('/media/'+f.photo.photoId)).status,404);
  await db.run('UPDATE shop SET demo=FALSE,publication_verified_at=NULL WHERE id=?',f.shop.id);assert.deepEqual((await req('/shops?ids='+f.shop.id)).data,[]);
});
test('account deletion revokes sessions, removes rows and queues durable private-media deletion',async()=>{
  const f=await fixtureShop(),a=f.merchant;
  assert.equal((await req('/me',{method:'DELETE',token:a.accessToken,body:{confirmation:'wrong'}})).status,400);
  const deleted=await req('/me',{method:'DELETE',token:a.accessToken,body:{confirmation:'DELETE'}});assert.equal(deleted.status,200,JSON.stringify(deleted.data));assert.equal((await req('/me',{token:a.accessToken})).status,401);assert.equal((await req('/media/'+f.photo.photoId)).status,404);
  assert.equal((await db.rows('SELECT id FROM app_user WHERE id=?',a.uid)).length,0);assert.equal((await db.rows('SELECT id FROM media_deletion WHERE id=?',f.photo.photoId)).length,1);
  await db.run('UPDATE media_deletion SET not_before=0 WHERE id=?',f.photo.photoId);await new Media(db).drain();assert.equal(await env.MEDIA.get('media/'+f.photo.photoId+'.jpg'),null);
});
test('account deletion requires a recent login',async()=>{
  const a=await actor();await db.run('UPDATE session_family SET created_at=? WHERE user_id=?',Date.now()-600000,a.uid);
  assert.equal((await req('/me',{method:'DELETE',token:a.accessToken,body:{confirmation:'DELETE'}})).data.error,'reauthentication_required');
});
test('media budget blocks extra uploads before creating an object',async()=>{
  const a=await actor('merchant'),budget='media:write:'+new Date().toISOString().slice(0,7);const old=(await db.rows('SELECT used FROM usage_budget WHERE bucket=?',budget))[0]?.used??0;
  await db.run('INSERT INTO usage_budget VALUES(?,5000) ON CONFLICT(bucket) DO UPDATE SET used=5000',budget);
  assert.equal((await req('/business/photos',{method:'POST',token:a.accessToken,body:{data:jpeg.toString('base64')}})).data.error,'media_quota_exceeded');await db.run('UPDATE usage_budget SET used=? WHERE bucket=?',old,budget);
});
test('scheduled retention removes expired drafts and reconciles abandoned uploads',async()=>{
  const a=await actor('pending');await db.run('UPDATE app_user SET created_at=? WHERE id=?',Date.now()-8*86400000,a.uid);
  const pid=crypto.randomUUID();await env.MEDIA.put('media/'+pid+'.jpg',jpeg);await db.run('INSERT INTO media_upload VALUES(?,?,?,?)',pid,a.uid,jpeg.length,Date.now()-3600000);
  await maintain(db);assert.equal((await db.rows('SELECT id FROM app_user WHERE id=?',a.uid)).length,0);assert.equal(await env.MEDIA.get('media/'+pid+'.jpg'),null);
});
test('logout supports one device and all devices without cross-account changes',async()=>{
  const a=await actor(),b=await new Auth(db).issue(a.uid);
  assert.equal((await req('/auth/logout',{method:'POST',token:a.accessToken,body:{all:false}})).status,200);assert.equal((await req('/me',{token:a.accessToken})).status,401);assert.equal((await req('/me',{token:b.accessToken})).status,200);
  await req('/auth/logout',{method:'POST',token:b.accessToken,body:{all:true}});assert.equal((await req('/me',{token:b.accessToken})).status,401);
});

test('expired access cannot report a successful logout while refresh remains usable',async()=>{
 for(const surface of ['native','web']) {
  const a=await actor(),other=await new Auth(db).issue(a.uid);
  await db.run('UPDATE access_session SET expires_at=0 WHERE family_id IN (SELECT id FROM session_family WHERE user_id=?)',a.uid);
  const csrf='q'.repeat(43),webHeaders={Origin:origin,Cookie:`SK_REFRESH=${a.refreshToken}; SK_XSRF=${csrf}`,'X-XSRF-TOKEN':csrf};
  const expired=await req('/auth/logout',{method:'POST',body:{all:true},...(surface==='native'?{token:a.accessToken}:{headers:webHeaders})});
  assert.equal(expired.status,401,'client must refresh before claiming logout completed');
  const refreshed=await req('/auth/native/refresh',{method:'POST',body:{refreshToken:a.refreshToken}});
  assert.equal(refreshed.status,200);
  assert.equal((await req('/auth/logout',{method:'POST',token:refreshed.data.accessToken,body:{all:true}})).status,200);
  for(const refreshToken of [refreshed.data.refreshToken,other.refreshToken])assert.equal((await req('/auth/native/refresh',{method:'POST',body:{refreshToken}})).status,401);
 }
});

test('publication cannot accept a sign without both learner-language meanings',async()=>{
 const f=await fixtureShop();
 for(const [en,ja] of [['','看板食堂'],['Sign restaurant',''],['','']]) {
  await db.run("UPDATE shop SET sign_meaning_en=?,sign_meaning_ja=? WHERE id=?",en,ja,f.shop.id);
  assert.equal((await req(`/business/shops/${f.shop.id}/submit`,{method:'POST',token:f.merchant.accessToken,body:{}})).data.error,'publication_incomplete');
 }
 await db.run("UPDATE shop SET status='pending' WHERE id=?",f.shop.id);
 const oldPending=await req(`/admin/shops/${f.shop.id}/review`,{method:'POST',token:admin.accessToken,body:{approved:true,contentChecked:true,note:'이전 대기 항목도 필수 번역을 확인해야 합니다.',revision:f.shop.revision}});
 assert.equal(oldPending.data.error,'publication_incomplete');
});

test('production redirects HTTP and secures API and static responses',async()=>{
 const redirect=await mf.dispatchFetch('http://sign.example/api/v1/health',{redirect:'manual'});assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+'/api/v1/health');
 assert.equal((await req('/health')).headers.get('strict-transport-security'),'max-age=31536000');
 const page=await mf.dispatchFetch(origin+'/');assert.equal(page.headers.get('x-frame-options'),'DENY');assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
});

test('study dictionaries reject JavaScript prototype keys',async()=>{
 const a=await actor();
 for(const target of ['__proto__','constructor','prototype']){
  const r=await req('/learning/sync',{method:'POST',token:a.accessToken,body:{installationId:'prototype-test',operations:[operation(target)]}});assert.equal(r.status,400);
 }
 const state=JSON.parse('{"progress":{"__proto__":{"seen":1,"level":1,"due":1}},"daily":{},"saved":[],"hidden":[]}');
 assert.equal((await req('/study',{method:'PUT',token:a.accessToken,body:{installationId:'prototype-test',revision:0,state}})).status,400);
});


test('signup keeps learner UI in English and merchant UI in Korean without a legacy sign type',async()=>{
  for(const role of ['learner','merchant']) {
    const a=await actor('pending'),token=a.accessToken;
    for(const kind of role==='merchant'?['privacy','business']:['privacy']) {
      const doc=(await req('/terms/'+kind+'?language=ko')).data;
      assert.equal((await req('/consents/'+kind,{method:'POST',token,body:{...doc,accepted:true,analytics:false}})).status,200);
    }
    const draft={role,languagePreference:'ko',nickname:'등록 확인',step:1,...(role==='merchant'?{name:'테스트 가게',city:'평택',address:'경기도 평택시 테스트로 1'}:{})};
    assert.equal((await req('/onboarding',{method:'PUT',token,body:{revision:0,draft}})).status,200);
    const done=await req('/onboarding/complete',{method:'POST',token,body:{revision:1}});
    assert.equal(done.status,200,JSON.stringify(done.data));assert.equal(done.data.role,role);assert.equal(done.data.languagePreference,role==='merchant'?'ko':'en');assert.equal(done.data.analyticsConsent,false);
    if(role==='merchant')assert.equal((await req('/business/shops',{token})).data[0].word_id,'G');
  }
});

test('place lookup requires a session and business eligibility; missing key has a usable configuration',async()=>{
  assert.equal((await req('/places/config')).status,401);
  assert.equal((await req('/places/search?query=평택')).status,401);
  const learner=await actor(),pending=await actor('pending'),merchant=await actor('merchant');
  assert.equal((await req('/places/config',{token:learner.accessToken})).status,403);
  assert.equal((await req('/places/search?query=평택',{token:learner.accessToken})).status,403);
  for(const a of [pending,merchant]) {
    const config=await req('/places/config',{token:a.accessToken});assert.equal(config.status,200);assert.deepEqual(config.data,{enabled:false,provider:'kakao'});
    assert.equal((await req('/places/search?query=평택',{token:a.accessToken})).data.error,'place_search_unavailable');
    assert.equal((await req('/places/search?query=a',{token:a.accessToken})).status,400);
    assert.equal((await req('/places/search?query=평택&page=46',{token:a.accessToken})).status,400);
  }
});

test('Kakao lookup uses server auth, safe URLs, road addresses and bounded categories',async()=>{
  const result=await kakaoPlaces('server-only','평택 국수',1,async(url,init)=>{
    assert.equal(url.origin,'https://dapi.kakao.com');assert.equal(url.searchParams.get('query'),'평택 국수');assert.equal(init.headers.Authorization,'KakaoAK server-only');assert.equal(init.redirect,'error');
    return new Response(JSON.stringify({meta:{is_end:false},documents:[
      {id:'123',place_name:'국수 가게',road_address_name:'경기 평택시 테스트로 1',address_name:'구주소',category_group_code:'FD6',place_url:'javascript:bad'},
      {id:'456',place_name:'사진관',road_address_name:'',address_name:'서울 중구 테스트길 2',category_group_code:''},
      {id:'evil/path',place_name:'invalid',address_name:'invalid'}]}));
  });
  assert.equal(result.places.length,2);assert.equal(result.places[0].address,'경기 평택시 테스트로 1');assert.equal(result.places[0].city,'경기 평택시');assert.equal(result.places[0].wordId,'B');assert.equal(result.places[0].url,'https://place.map.kakao.com/123');assert.equal(result.places[1].wordId,'G');assert.equal(result.hasMore,true);
  assert.ok(!JSON.stringify(result).includes('server-only'));
  await assert.rejects(kakaoPlaces('key','평택',1,async()=>new Response('quota',{status:429})),error=>error.code==='place_search_unavailable');
  await assert.rejects(kakaoPlaces('key','평택',1,async()=>{throw new Error('key-sensitive');}),error=>error.code==='place_search_unavailable'&&!error.message.includes('sensitive'));
});

test('repeat Google login preserves the registered account role and does not reuse another account draft',async()=>{
  for(const role of ['merchant','learner']) {
    const a=await actor(role),sub='repeat-'+a.uid;
    await db.run('INSERT INTO identity_link VALUES(?,?,?)','google',sub,a.uid);
    assert.equal((await req('/auth/logout',{method:'POST',token:a.accessToken,body:{all:false}})).status,200);
    const c=(await req('/auth/native/challenge',{method:'POST',body:{provider:'google'}})).data;
    const login=await req('/auth/native/login',{method:'POST',body:{challengeId:c.challengeId,idToken:await jwt(c.nonce,{sub,email:a.uid+'@test.invalid'})}});
    assert.equal(login.status,200);assert.equal(login.data.user.id,a.uid);assert.equal(login.data.user.role,role);assert.equal(login.data.user.onboardingComplete,true);
    assert.equal((await req('/onboarding',{token:login.data.accessToken})).data.revision,0);
  }
});


test('developer controls are server allowlisted and reject resetting a different account',async()=>{
  assert.equal((await req('/developer/config')).status,401);
  const normal=await actor('merchant');
  assert.deepEqual((await req('/developer/config',{token:normal.accessToken})).data,{enabled:false});
  assert.equal((await req('/developer/reset',{method:'POST',token:normal.accessToken,body:{accountId:normal.uid,profileRevision:0,confirmation:'RESET_MY_TEST_ACCOUNT'}})).status,403);
  const f=await fixtureShop(),a=f.merchant;
  await db.run('INSERT INTO identity_link VALUES(?,?,?)','google','developer-reset',a.uid);
  const config=await req('/developer/config',{token:a.accessToken});assert.equal(config.data.enabled,true);assert.equal(config.data.shops,1);assert.equal(config.data.photos,1);
  for(const body of [{accountId:a.uid,profileRevision:0},{accountId:normal.uid,profileRevision:0,confirmation:'RESET_MY_TEST_ACCOUNT'}]) {
    assert.equal((await req('/developer/reset',{method:'POST',token:a.accessToken,body})).status,400);
    assert.equal((await db.rows('SELECT id FROM shop WHERE id=?',f.shop.id)).length,1);
  }
  const state={progress:{},daily:{},saved:[f.shop.id],hidden:[]};
  await req('/study',{method:'PUT',token:normal.accessToken,body:{installationId:'developer-other-device',revision:0,state}});
  await db.run('INSERT INTO study_snapshot VALUES(?,?,?,?,?)',a.uid,'developer-test-device',1,JSON.stringify(state),Date.now());
  const otherSession=await new Auth(db).issue(a.uid);
  const reset=await req('/developer/reset',{method:'POST',token:a.accessToken,body:{accountId:a.uid,profileRevision:0,confirmation:'RESET_MY_TEST_ACCOUNT'}});
  assert.equal(reset.status,200,JSON.stringify(reset.data));const u=reset.data.user;
  assert.notEqual(u.id,a.uid);assert.equal(u.role,'pending');assert.equal(u.onboardingComplete,false);assert.equal(u.privacyVersion,'');assert.equal(u.analyticsConsent,false);
  assert.equal((await db.rows('SELECT id FROM app_user WHERE id=?',a.uid)).length,0);
  assert.equal((await db.rows('SELECT id FROM shop WHERE id=?',f.shop.id)).length,0);
  assert.equal((await db.rows('SELECT * FROM study_snapshot WHERE user_id=?',a.uid)).length,0);
  assert.equal((await db.rows('SELECT id FROM media_deletion WHERE id=?',f.photo.photoId)).length,1);
  assert.equal((await req('/me',{token:otherSession.accessToken})).status,401);
  assert.equal((await req('/auth/native/refresh',{method:'POST',body:{refreshToken:a.refreshToken}})).status,401);
  assert.equal((await req('/me',{token:normal.accessToken})).status,200);
  assert.equal((await req('/developer/config',{token:reset.data.accessToken})).data.enabled,true);
  assert.equal((await req('/onboarding',{token:reset.data.accessToken})).data.revision,0);
  const c=(await req('/auth/native/challenge',{method:'POST',body:{provider:'google'}})).data;
  const again=await req('/auth/native/login',{method:'POST',body:{challengeId:c.challengeId,idToken:await jwt(c.nonce,{sub:'developer-reset',email:a.uid+'@test.invalid'})}});
  assert.equal(again.status,200);assert.equal(again.data.user.id,u.id);
});

test('developer reset requires fresh Google authentication',async()=>{
  const a=await actor('merchant');await db.run('INSERT INTO identity_link VALUES(?,?,?)','google','developer-expired',a.uid);
  await db.run('UPDATE session_family SET created_at=? WHERE user_id=?',Date.now()-360000,a.uid);
  const result=await req('/developer/reset',{method:'POST',token:a.accessToken,body:{accountId:a.uid,profileRevision:0,confirmation:'RESET_MY_TEST_ACCOUNT'}});
  assert.equal(result.status,403);assert.equal(result.data.error,'reauthentication_required');
  assert.equal((await req('/me',{token:a.accessToken})).data.role,'merchant');
});

test('concurrent developer resets recreate exactly one account',async()=>{
  const a=await actor('learner');await db.run('INSERT INTO identity_link VALUES(?,?,?)','google','developer-race',a.uid);
  const results=await Promise.all([1,2].map(()=>req('/developer/reset',{method:'POST',token:a.accessToken,body:{accountId:a.uid,profileRevision:0,confirmation:'RESET_MY_TEST_ACCOUNT'}})));
  assert.equal(results.filter(r=>r.status===200).length,1,JSON.stringify(results.map(r=>({status:r.status,error:r.data.error}))));
  const link=await db.rows("SELECT user_id FROM identity_link WHERE provider='google' AND subject='developer-race'");assert.equal(link.length,1);assert.notEqual(link[0].user_id,a.uid);
  const successful=results.find(r=>r.status===200);assert.equal((await req('/me',{token:successful.data.accessToken})).data.id,link[0].user_id);
});

 test('legacy learner locale is normalized without changing account type; Japanese remains Japanese',async()=>{
  for (const [language,expected] of [['ko','en'],['system','en'],['ja','ja'],['en','en']]) {
    const a=await actor('learner',{language});
    const r=await req('/me',{token:a.accessToken});
    assert.equal(r.status,200);assert.equal(r.data.role,'learner');assert.equal(r.data.languagePreference,expected);
  }
});
