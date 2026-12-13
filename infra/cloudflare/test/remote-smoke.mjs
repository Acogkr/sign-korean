// Explicitly creates and removes synthetic, unpublished fixtures in this project's D1/R2.
// No Google login bypass is added to the deployed API. Tokens never leave memory/logging boundaries.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import sharp from 'sharp';
if(!process.argv.includes('--isolated-write-check'))throw new Error('Pass --isolated-write-check to allow temporary synthetic records.');
const config=JSON.parse(readFileSync('wrangler.json','utf8')),account=config.account_id,database=config.d1_databases[0].database_id,origin='https://sign.acog.kr';
assert.equal(config.name,'sign-korean');assert.equal(config.routes[0].pattern,'sign.acog.kr');
const auth=JSON.parse(execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','auth','token','--json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const authToken=auth.token;
const checks=[],actors=[];let photoId;
async function sql(query,params=[]){
 const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`,{method:'POST',headers:{Authorization:'Bearer '+authToken,'Content-Type':'application/json'},body:JSON.stringify({sql:query,params})});
 const data=await response.json();if(!data.success)throw new Error('D1 query failed: '+JSON.stringify(data.errors));return data.result[0].results;
}
async function request(path,expected=200,{method='GET',body,token,headers={}}={}){
 const start=performance.now(),r=await fetch(origin+'/api/v1'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
 const content=r.headers.get('content-type')??'',data=content.includes('json')?await r.json():new Uint8Array(await r.arrayBuffer());
 checks.push({method,path:path.replace(/[0-9a-f-]{36}/g,':fixture'),status:r.status,expected,elapsedMs:Math.round(performance.now()-start)});
 assert.equal(r.status,expected,`${method} ${path}: ${r.status} ${JSON.stringify(data).slice(0,100)}`);return data;
}
async function actor(role){
 const uid=randomUUID(),family=randomUUID(),token=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(token).digest('hex'),time=Date.now();
 const a={uid,family,token};actors.push(a);
 await sql('INSERT INTO app_user(id,email,nickname,role,language,onboarding_complete,privacy_version,business_version,created_at) VALUES(?,?,?,?,?,1,?,?,?)',[uid,`workers-smoke-${uid}@test.invalid`,'Migration verification',role,role==='merchant'?'ko':'en','2026-10-30.workers.1',role==='merchant'?'2026-10-30.business.workers.1':'',time]);
 await sql('INSERT INTO session_family VALUES(?,?,?,?,0)',[family,uid,time,time+600000]);await sql('INSERT INTO access_session VALUES(?,?,?)',[hash,family,time+600000]);return a;
}
try{
 assert.equal((await request('/health')).runtime,'cloudflare-workers');
 const expectedClient=(config.vars.SIGN_GOOGLE_CLIENT_IDS??'').split(',').map(value=>value.trim()).filter(Boolean)[0]??'';
 const authConfig=await request('/auth/config');assert.equal(authConfig.googleEnabled,Boolean(expectedClient));assert.equal(authConfig.googleWebClientId,expectedClient);
 await request('/qa/login',404,{method:'POST',body:{}});await request('/business/dashboard',401);await request('/me',403,{headers:{Origin:'https://untrusted.invalid'}});
 for(const language of ['ko','en','ja'])assert.equal((await request('/terms/privacy?language='+language)).language,language);
 await request('/shops');
 const merchant=await actor('merchant'),learner=await actor('learner');
 await request('/me',200,{token:merchant.token});
 const bytes=await sharp(randomBytes(1000*1000*3),{raw:{width:1000,height:1000,channels:3}}).jpeg({quality:90}).toBuffer();assert(bytes.length<1024*1024);
 const photo=await request('/business/photos',200,{method:'POST',token:merchant.token,body:{data:bytes.toString('base64')}});photoId=photo.photoId;
 assert((await request('/media/'+photoId,200,{token:merchant.token})).length>500000);
 await request('/media/'+photoId,404);await request('/media/'+photoId,404,{token:learner.token});
 const shop=await request('/business/shops',200,{method:'POST',token:merchant.token,body:{name:'Workers verification — unpublished',city:'Test',address:'Synthetic test fixture',wordId:'B',photoId,rightsConfirmed:true}});
 assert.equal(shop.status,'draft');assert.equal((await request('/shops?ids='+shop.id)).length,0);
 await request('/business/dashboard?days=7',200,{token:merchant.token});
 for(const target of ['__proto__','constructor','prototype'])await request('/learning/sync',400,{method:'POST',token:learner.token,body:{installationId:'remote-prototype-test',operations:[{id:randomUUID(),kind:'answer',target,at:Date.now(),day:new Date().toISOString().slice(0,10),value:true}]}});
 const at=Date.now(),operations=Array.from({length:200},(_,i)=>({id:randomUUID(),kind:'answer',target:'smoke-sign-'+i,at:at-i,day:new Date(at).toISOString().slice(0,10),value:i%2===0}));
 const first=await request('/learning/sync',200,{method:'POST',token:learner.token,body:{installationId:'workers-remote-verification',operations}});
 const second=await request('/learning/sync',200,{method:'POST',token:learner.token,body:{installationId:'workers-remote-verification',operations}});
 assert.equal(Object.keys(first.state.progress).length,200);assert.deepEqual(first.state,second.state);
 checks.push({name:'large-photo',bytes:bytes.length,pass:true},{name:'idempotent-200-operations',pass:true});
 for(const a of actors){await request('/me',200,{method:'DELETE',token:a.token,body:{confirmation:'DELETE'}});await request('/me',401,{token:a.token});}
 await request('/media/'+photoId,404);
}finally{
 // Cleanup only IDs allocated by this script, even if an assertion failed.
 for(const a of actors){
  if(photoId)await sql('INSERT OR IGNORE INTO media_deletion(id,created_at,size_bytes) SELECT id,?,size_bytes FROM media_file WHERE id=? AND owner_id=?',[Date.now(),photoId,a.uid]);
  await sql('DELETE FROM app_user WHERE id=?',[a.uid]);
 }
 if(photoId){
  execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','r2','object','delete','sign-korean-media/media/'+photoId+'.jpg','--remote'],{stdio:['ignore','pipe','pipe']});
  await sql("UPDATE usage_budget SET used=MAX(0,used-COALESCE((SELECT size_bytes FROM media_deletion WHERE id=?),0)) WHERE bucket='media:bytes'",[photoId]);
  await sql('DELETE FROM media_upload WHERE id=?',[photoId]);await sql('DELETE FROM media_deletion WHERE id=?',[photoId]);
 }
 const remaining=await sql("SELECT COUNT(*) AS count FROM app_user WHERE email LIKE 'workers-smoke-%@test.invalid'");assert.equal(remaining[0].count,0);
 const dir='../../verification/workers-migration-2026-10-30';mkdirSync(dir,{recursive:true});writeFileSync(dir+'/remote-checks.json',JSON.stringify({at:new Date().toISOString(),origin,checks,syntheticAccountsRemoved:true,syntheticPhotosRemoved:!!photoId,googleLoginTested:false},null,2)+'\n');
 console.log(JSON.stringify({checked:checks.length,failed:checks.filter(c=>c.expected&&c.expected!==c.status).length,syntheticAccountsRemoved:true,syntheticPhotosRemoved:!!photoId}));
}
