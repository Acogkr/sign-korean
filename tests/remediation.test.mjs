import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {emptyStudy,plan,learningCatalog} from '../packages/domain/index.ts';
import {normalizeStudy,recordAnswer,applyOperation} from '../packages/domain/study-state.ts';
import {createAccountStudySync} from '../apps/mobile/src/account-study-sync.ts';
import {createDurableVault,CorruptVault} from '../apps/mobile/src/durable-vault.ts';
const require=createRequire(import.meta.url);
const {validateRelease}=require('../scripts/release-policy.cjs');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}};
test('partial historical snapshots are normalized at the restore boundary',()=>{
 const s=normalizeStudy({daily:{}});assert.doesNotThrow(()=>plan(s));assert.deepEqual(s.progress,{});
 assert.throws(()=>normalizeStudy({progress:{bad:{level:8,due:0,seen:1}}}),/invalid_study/);
 assert.throws(()=>normalizeStudy({daily:{'2026-10-29':{studied:1,known:2,reviewed:0}}}),/invalid_study/);
});
test('hinted Know it stays known and records a stable outbox event',()=>{
 const s=emptyStudy();s.session={ids:['sign-1'],index:0,hinted:true,review:false};
 const n=recordAnswer(s,'sign-1',true,'event-000000000001');
 assert.equal(n.progress['sign-1'].level,1);assert.equal(n.pending[0].value,true);assert.equal(n.session.index,1);
});
test('merchant sign translation is never substituted with sales copy',()=>{
 const s={id:'shop',name:'식당',sign_text:'식당',photo_id:'photo',learning_id:'sign',business_registered:true,offerings_ko:'식사',offerings_en:'Meals',offerings_ja:'お食事'};
 assert.notEqual(learningCatalog([s]).at(-1).en,'Meals');
 assert.equal(learningCatalog([{...s,sign_meaning_en:'Restaurant'}]).at(-1).en,'Restaurant');
});
test('account sync retains an answer made during upload and acknowledges each once',async()=>{
 let local={state:recordAnswer(emptyStudy(),'a',false,'event-000000000001'),revision:0};let remote=emptyStudy();const seen=new Set();const gate=deferred(),started=deferred();let calls=0;
 const sync=createAccountStudySync({read:()=>local,upload:async ops=>{if(++calls===1){started.resolve();await gate.promise}for(const o of ops)if(!seen.has(o.id)){remote=applyOperation(remote,o);seen.add(o.id)}return{state:remote,revision:calls,acknowledged:ops.map(o=>o.id)}},apply:v=>local=v,cache:async()=>{}});
 const task=sync();await started.promise;local.state=recordAnswer(local.state,'b',true,'event-000000000002');gate.resolve();await task;
 assert.equal(seen.size,2);assert.equal(calls,2);assert.equal(local.state.pending.length,0);assert.equal(Object.values(local.state.daily)[0].studied,2);
});
test('an offline outbox retries without erasing local study',async()=>{
 let local={state:recordAnswer(emptyStudy(),'a',true,'event-000000000003'),revision:0};let offline=true;
 const sync=createAccountStudySync({read:()=>local,upload:async ops=>{if(offline)throw Error('offline');return{state:applyOperation(emptyStudy(),ops[0]),revision:1,acknowledged:ops.map(o=>o.id)}},apply:v=>local=v,cache:async()=>{}});
 await assert.rejects(sync(),/offline/);assert.equal(local.state.pending.length,1);offline=false;await sync();assert.equal(local.state.pending.length,0);assert.equal(local.state.progress.a.seen,1);
});
test('an old account response cannot replace a new account local state',async()=>{
 let active=true,applied=0;const gate=deferred();
 const sync=createAccountStudySync({active:()=>active,read:()=>({state:emptyStudy(),revision:0}),upload:async()=>{await gate.promise;return{state:emptyStudy(),revision:1,acknowledged:[]}},apply:()=>applied++,cache:async()=>{}});
 const pending=sync();await Promise.resolve();active=false;gate.resolve();await pending;assert.equal(applied,0);
});
test('idle account sync preserves state identity and does not trigger an autosave loop',async()=>{
 let local={state:{...emptyStudy(),session:undefined,schemaVersion:2,pending:[],accountSynced:true},revision:1};const original=local.state;
 await createAccountStudySync({read:()=>local,upload:async()=>({state:emptyStudy(),revision:2,acknowledged:[]}),apply:v=>local=v,cache:async()=>{}})();assert.equal(local.state,original);
});
function vaultFixture(){const files=new Map();let truncate=false;const vault=createDurableVault({read:async p=>files.get(p)??null,write:async(p,v)=>{files.set(p,truncate?'broken':v)},remove:async p=>files.delete(p),encode:async v=>JSON.stringify(v),decode:async v=>JSON.parse(v)});return{files,vault,set truncate(v){truncate=v}}}
test('interrupted encrypted generation write retains the previously verified copy',async()=>{
 const f=vaultFixture();await f.vault.write('study',{count:1});f.truncate=true;await assert.rejects(f.vault.write('study',{count:2}));assert.deepEqual(await f.vault.read('study',{}),{count:1});f.truncate=false;await f.vault.write('study',{count:3});assert.deepEqual(await f.vault.read('study',{}),{count:3});
});
test('unrecoverable local corruption is reported rather than silently returning empty data',async()=>{
 const f=vaultFixture();f.files.set('study.0','broken');await assert.rejects(f.vault.read('study',{}),CorruptVault);
});
test('legacy encrypted files migrate before deletion and erase removes all generations',async()=>{
 const f=vaultFixture();f.files.set('study',JSON.stringify({count:2}));assert.deepEqual(await f.vault.read('study',{}),{count:2});await f.vault.write('study',{count:3});assert.equal(f.files.has('study'),false);await f.vault.write('study',{count:4});await f.vault.erase('study');assert.equal(f.files.size,0);
});
test('release policy rejects missing environment, QA, unlicensed photos and placeholder URLs',()=>{
 assert.ok(validateRelease({}, {sources:[{commercialUseApproved:false}]}).length>=4);
 const env={SIGN_RELEASE:'1',EXPO_PUBLIC_API_URL:'https://api.example.com',EXPO_PUBLIC_BUSINESS_WEB_URL:'https://example.com',EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID:'123-test.apps.googleusercontent.com'};
 assert.deepEqual(validateRelease(env,{sources:[{commercialUseApproved:true}]}),[]);
 assert.ok(validateRelease({...env,EXPO_PUBLIC_QA_ENABLED:'1'},{sources:[{commercialUseApproved:true}]}).length);
 assert.ok(validateRelease({...env,EXPO_PUBLIC_API_URL:'https://api.invalid'},{sources:[{commercialUseApproved:true}]}).length);
});
const apiSource=ts.transpileModule(fs.readFileSync(new URL('../apps/business-web/src/api.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function browserFixture(){let token='',valid=false,revoked=false,refreshes=0,writes=0;const locks=new Map();const navigator={locks:{request:(name,work)=>{const task=(locks.get(name)||Promise.resolve()).catch(()=>{}).then(work);locks.set(name,task);return task}}};
 const fetch=async(url,o)=>{let status=200,data={ok:true};
 if(url.endsWith('/auth/csrf'))data={csrfToken:token||(token='current-token')};
 else if(o.method!=='GET'&&o.headers['X-XSRF-TOKEN']!==token){status=403;data={error:'csrf_rejected'}}
 else if(url.endsWith('/auth/web/refresh')){refreshes++;if(revoked){status=401;data={error:'unauthorized'}}else valid=true}
 else if(!valid){status=401;data={error:'session_expired'}}
 else if(o.method!=='GET')writes++;
 return{ok:status===200,status,json:async()=>data};};
 function tab(){const exports={};vm.runInNewContext(apiSource,{exports,fetch,navigator,AbortSignal,Set,Promise,Error});exports.bindAccount("A");return exports}
 return{tab,expire:()=>{valid=false},login:()=>{valid=true},revoke:()=>{valid=false;revoked=true},rotate:()=>{token='new-token'},get refreshes(){return refreshes},get writes(){return writes}};
}
test('two web tabs recover simultaneous expiry with a single token rotation',async()=>{
 const f=browserFixture(),a=f.tab(),b=f.tab();await Promise.all([a.request('/business/dashboard'),b.request('/business/dashboard')]);assert.equal(f.refreshes,1);
});
test('web writes fetch the current CSRF token after another tab rotates it',async()=>{
 const f=browserFixture();f.login();const a=f.tab(),b=f.tab();await a.request('/me','PUT',{});f.rotate();await b.request('/me','PUT',{});await a.request('/me','PUT',{});assert.equal(f.writes,3);
});
test('revoked web sessions notify the shell to return to sign-in',async()=>{
 const f=browserFixture(),a=f.tab();let expired=0;a.onSessionExpired(()=>expired++);f.revoke();await assert.rejects(a.request('/business/dashboard'),/session_expired/);assert.equal(expired,1);
});
const nativeSource=ts.transpileModule(fs.readFileSync(new URL('../apps/mobile/src/api.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const sessionSource=ts.transpileModule(fs.readFileSync(new URL('../apps/mobile/src/session-vault.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
test('startup preserves refresh and cached identity during 429 or server outages',async()=>{
 for(const status of [0,429,500,503,401]){
  let token='valid-refresh',user={id:'offline-user'};const session={};vm.runInNewContext(sessionSource,{exports:session});const api={};
  const storage={tokenStorage:{get:async()=>token,set:async v=>token=v,clear:async()=>token=null},readLocal:async()=>user,writeLocal:async(k,v)=>user=v};
  const req=name=>name==='react-native'?{Platform:{OS:'android'}}:name==='./storage'?storage:name==='./session-vault'?session:{};
  vm.runInNewContext(nativeSource,{exports:api,require:req,__DEV__:true,process:{env:{}},Set,AbortController,setTimeout,clearTimeout,fetch:async()=>{if(!status)throw Error('offline');return{status,ok:false,json:async()=>({error:status===401?'unauthorized':'unavailable'})}}});
  const restored=await api.restoreSession();assert.equal(token!==null,status!==401,String(status));assert.equal(restored?.id??null,status===401?null:'offline-user');
 }
});
test('deepmerge rejects poisoned source and target prototypes after the local backport',()=>{
 const merge=require('deepmerge');
 const poisoned=JSON.parse('{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"isAdmin":true}},"safe":{"value":1}}');
 for(const result of [merge({},poisoned),merge(poisoned,{}),merge({nested:poisoned},{nested:{safe:{value:2}}})]){
  assert.equal(result.isAdmin,undefined);assert.equal(Object.prototype.isAdmin,undefined);assert.equal(Object.getPrototypeOf(result),Object.prototype);
 }
});
function nativeFixture(fetch) {
 let token=null,user=null;const session={};vm.runInNewContext(sessionSource,{exports:session});const api={};
 const storage={tokenStorage:{get:async()=>token,set:async v=>token=v,clear:async()=>token=null},readLocal:async()=>user,writeLocal:async(k,v)=>user=v};
 const req=name=>name==='react-native'?{Platform:{OS:'android'}}:name==='./storage'?storage:name==='./session-vault'?session:{};
 vm.runInNewContext(nativeSource,{exports:api,require:req,__DEV__:true,process:{env:{}},Set,AbortController,setTimeout,clearTimeout,fetch});
 return {api,get token(){return token}};
}
test('web logout renews expired access before revoking the session',async()=>{
 const f=browserFixture(),a=f.tab();
 await a.request('/auth/logout','POST',{all:true});
 assert.equal(f.refreshes,1);assert.equal(f.writes,1);
});
test('native logout renews expired access and retries with the new token',async()=>{
 const sent=[];
 const f=nativeFixture(async(url,o)=>{
  sent.push([url,o.headers.Authorization]);
  const refreshing=url.endsWith('/auth/native/refresh'),ok=refreshing||o.headers.Authorization==='Bearer fresh-access';
  return {status:ok?200:401,ok,json:async()=>refreshing?{accessToken:'fresh-access',refreshToken:'fresh-refresh',user:{id:'A'}}:ok?{ok:true}:{error:'session_expired'}};
 });
 await f.api.acceptSession({accessToken:'expired-access',refreshToken:'old-refresh',user:{id:'A'}});
 await f.api.request('/auth/logout','POST',{all:true});
 assert.equal(sent.length,3);assert.equal(sent.at(-1)[1],'Bearer fresh-access');
});
test('delayed responses from A cannot retry or return under B credentials',async()=>{
 for(const status of [200,401]) {
  const gate=deferred();const sent=[];const f=nativeFixture(async(url,o)=>{sent.push({url,token:o.headers.Authorization});await gate.promise;return{status,ok:status===200,json:async()=>({ok:true})}});
  await f.api.acceptSession({accessToken:'A',refreshToken:'A-refresh',user:{id:'A'}});
  const pending=f.api.request('/learning/sync','POST',{operations:['A-private']});
  const rejected=assert.rejects(pending,/session_changed/);
  await f.api.clearSession();await f.api.acceptSession({accessToken:'B',refreshToken:'B-refresh',user:{id:'B'}});gate.resolve();await rejected;
  assert.equal(sent.length,1);assert.equal(sent[0].token,'Bearer A');assert.equal(f.token,'B-refresh');
 }
});
test('the same login can rotate and retry a request once',async()=>{
 const sent=[];const f=nativeFixture(async(url,o)=>{sent.push(url);const refresh=url.endsWith('/auth/native/refresh');return{status:sent.length===1?401:200,ok:sent.length>1,json:async()=>refresh?{accessToken:'A-new',refreshToken:'A-next',user:{id:'A'}}:{ok:true}}});
 await f.api.acceptSession({accessToken:'A',refreshToken:'A-refresh',user:{id:'A'}});assert.equal((await f.api.request('/learning/sync','POST',{})).ok,true);assert.equal(sent.length,3);assert.equal(f.token,'A-next');
});
test('read I/O failure in one encrypted slot recovers the other authenticated generation',async()=>{
 const vault=createDurableVault({read:async p=>{if(p==='study')throw Error('EIO');return p==='study.0'?JSON.stringify({generation:1,value:{pending:['answer']}}):null},write:async()=>{},remove:async()=>{},encode:async v=>JSON.stringify(v),decode:async v=>JSON.parse(v)});
 assert.deepEqual(await vault.read('study',{}),{pending:['answer']});
});

function webTab(fetch, extras={}) { const exports={}; vm.runInNewContext(apiSource,{exports,fetch,navigator:{locks:{request:async(name,work)=>work()}},AbortSignal,Set,Promise,Error,...extras}); return exports; }
test('temporary web refresh failures keep the shell and unsaved editor alive',async()=>{
 for(const status of [429,500,503])for(const point of ['probe','refresh']){
  let expired=0;
  const api=webTab(async(url)=>{
   const csrf=url.endsWith('/auth/csrf');const fail=point==='probe'?url.endsWith('/me'):url.endsWith('/auth/web/refresh');
   const code=csrf?200:fail?status:401;
   return {ok:code===200,status:code,json:async()=>csrf?{csrfToken:'csrf'}:{error:code===401?'session_expired':'unavailable'}};
  });
  api.bindAccount('A');api.onSessionExpired(()=>expired++);
  await assert.rejects(api.request('/business/dashboard'),e=>e.status===status);
  assert.equal(expired,0,`${point} ${status}`);
 }
});
test('web late 200 and 401 cannot escape the old login generation',async()=>{
 for(const status of [200,401]){
  const gate=deferred();let requests=0;const api=webTab(async()=>{requests++;await gate.promise;return{ok:status===200,status,json:async()=>status===200?{shops:['A-private']}:{error:'session_expired'}}});
  api.bindAccount('A');const pending=api.request('/business/dashboard');const rejected=assert.rejects(pending,/session_changed/);
  api.bindAccount('B');gate.resolve();await rejected;assert.equal(requests,1);
 }
});
test('web queued writes check login generation again after obtaining CSRF',async()=>{
 const gate=deferred(),started=deferred();const sent=[];const api=webTab(async(url,o)=>{sent.push(url);started.resolve();await gate.promise;return{ok:true,status:200,json:async()=>({csrfToken:'csrf'})}});
 api.bindAccount('A');const pending=api.request('/business/shops','POST',{name:'A-private'});const rejected=assert.rejects(pending,/session_changed/);await started.promise;api.bindAccount('B');gate.resolve();await rejected;assert.equal(sent.length,1);
});
test('cross-tab account changes cancel pending requests before an old response is applied',async()=>{
 const channels=[];class Channel{constructor(){channels.push(this)}postMessage(data){for(const c of channels)if(c!==this)c.onmessage?.({data})}}
 const gate=deferred();const fetch=async()=>{await gate.promise;return{ok:true,status:200,json:async()=>({shops:['A-private']})}};
 const a=webTab(fetch,{window:{},BroadcastChannel:Channel}),b=webTab(fetch,{window:{},BroadcastChannel:Channel});a.bindAccount('A');b.bindAccount('A');let expired=0;a.onSessionExpired(()=>expired++);
 const pending=a.request('/business/dashboard');const rejected=assert.rejects(pending,/session_changed/);b.bindAccount('B');gate.resolve();await rejected;assert.equal(expired,1);
});
test('web expected account travels with every authenticated write',async()=>{
 const sent=[];const api=webTab(async(url,o)=>{sent.push([url,o.headers['X-Account-ID']]);return{ok:true,status:200,json:async()=>url.endsWith('/auth/csrf')?{csrfToken:'csrf'}:{ok:true}}});
 api.bindAccount('account-A');await api.request('/business/shops','POST',{});assert.equal(sent.at(-1)[1],'account-A');
});
test('expired Google challenge creates a new nonce and requires a fresh credential',async()=>{
 const api=webTab(()=>{}),exp={};const source=ts.transpileModule(fs.readFileSync(new URL('../apps/business-web/src/google-login.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(source,{exports:exp,require:()=>api});let c=0,callback;const sent=[],nonces=[],users=[];
 const google={accounts:{id:{initialize:options=>{callback=options.callback;nonces.push(options.nonce)},renderButton:()=>{}}}};
 const request=async(path,method,body)=>{if(path.endsWith('/challenge'))return{challengeId:`c${++c}`,nonce:`n${c}`};sent.push(body);if(body.challengeId==='c1')throw new api.ApiError('challenge_expired',401);return{id:'A'}};
 await exp.prepareGoogleLogin({request,google,clientId:'test',element:{replaceChildren(){}},onLogin:u=>users.push(u),run:fn=>fn(),active:()=>true});
 await assert.rejects(callback({credential:'old-token'}),/challenge_expired/);assert.deepEqual(nonces,['n1','n2']);assert.equal(sent.length,1);
 await callback({credential:'fresh-token'});assert.equal(sent[1].challengeId,'c2');assert.equal(sent[1].idToken,'fresh-token');assert.equal(users[0].id,'A');
});
test('asynchronous file preparation retains the account that opened the editor',async()=>{
 let sent=0;const api=webTab(async()=>{sent++;return{ok:true,status:200,json:async()=>({photoId:'photo'})}});
 api.bindAccount('A');const upload=api.createAccountRequest('A');api.bindAccount(null);api.bindAccount('B');await assert.rejects(upload('/business/photos','POST',{data:'A-private-photo'}),/session_changed/);assert.equal(sent,0);
});
test('invalidated web sessions cannot send a new private request with unbound cookies',async()=>{
 let sent=0;const api=webTab(async()=>{sent++});await assert.rejects(api.request('/business/photos','POST',{}),/session_changed/);assert.equal(sent,0);
});
test('a new account never reuses the previous account refresh promise',async()=>{
 const gate=deferred(),started=deferred();let bValid=false,expired=0,refreshes=0;
 const api=webTab(async(url,o)=>{
  const who=o.headers['X-Account-ID'];let status=200,data={};
  if(url.endsWith('/auth/csrf'))data={csrfToken:'csrf'};
  else if(who==='A'&&url.endsWith('/me')){started.resolve();await gate.promise;status=401;data={error:'session_expired'}}
  else if(url.endsWith('/auth/web/refresh')){refreshes++;bValid=true;data={id:'B'}}
  else if(who==='A'||!bValid){status=401;data={error:'session_expired'}}
  else data={ok:true};
  return{ok:status===200,status,json:async()=>data};
 });
 api.bindAccount('A');const old=api.request('/business/dashboard');const rejected=assert.rejects(old,/session_changed/);await started.promise;api.bindAccount('B');api.onSessionExpired(()=>expired++);
 const current=api.request('/business/dashboard');gate.resolve();await rejected;assert.equal((await current).ok,true);assert.equal(expired,0);assert.equal(refreshes,1);
});
const {finishRegistration}=await import('../packages/domain/registration.ts');
test('committed registration opens the account even when local draft cleanup fails',async()=>{
 let opened=null;await finishRegistration({accountId:'A',save:async()=>{},complete:async()=>({id:'A',onboardingComplete:true}),loadUser:async()=>{throw Error('unused')},onComplete:u=>opened=u,cleanup:async()=>{throw Error('disk-unavailable')}});assert.equal(opened.id,'A');
});
test('registration resolves a lost completion response from the committed server account',async()=>{
 let opened=null;await finishRegistration({accountId:'A',save:async()=>{},complete:async()=>{throw Error('network')},loadUser:async()=>({id:'A',onboardingComplete:true}),onComplete:u=>opened=u});assert.equal(opened.id,'A');
});
test('retry after a committed registration does not keep the already-complete form open',async()=>{
 let opened=null;await finishRegistration({accountId:'A',save:async()=>{throw Error('already_complete')},complete:async()=>{throw Error('unused')},loadUser:async()=>({id:'A',onboardingComplete:true}),onComplete:u=>opened=u});assert.equal(opened.id,'A');
});
test('uncommitted registration conflicts preserve the form and local draft',async()=>{
 let opened=false,erased=false;await assert.rejects(finishRegistration({accountId:'A',save:async()=>{throw Error('revision_conflict')},complete:async()=>({id:'A',onboardingComplete:true}),loadUser:async()=>({id:'A',onboardingComplete:false}),onComplete:()=>opened=true,cleanup:async()=>{erased=true}}),/revision_conflict/);assert.equal(opened,false);assert.equal(erased,false);
});
test('registration recovery cannot complete or erase a different accounts draft',async()=>{
 let opened=false,erased=false;await assert.rejects(finishRegistration({accountId:'A',save:async()=>{throw Error('session_changed')},complete:async()=>({id:'A',onboardingComplete:true}),loadUser:async()=>({id:'B',onboardingComplete:true}),onComplete:()=>opened=true,cleanup:async()=>{erased=true}}),/session_changed/);assert.equal(opened,false);assert.equal(erased,false);
});
