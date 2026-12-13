import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSessionVault,SessionEnded} from '../apps/mobile/src/session-vault.ts';
import {createStudySync,StudyConflict,pristineStudy} from '../apps/mobile/src/study-sync.ts';
import {swipeIntent} from '../apps/mobile/src/swipe-intent.ts';
import {emptyStudy,answer,dayKey,learningSigns} from '../packages/domain/index.ts';
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const pair=n=>({accessToken:'access-'+n,refreshToken:'refresh-'+n,user:{id:n}});
function fixture(){const saved={token:'old',user:{id:'old'}};const vault=createSessionVault({get:async()=>saved.token,set:async v=>{saved.token=v},clear:async()=>{saved.token=null},cache:async v=>{saved.user=v}});return {vault,saved}}
test('simultaneous expired API calls rotate the refresh token once',async()=>{
 const {vault,saved}=fixture(), gate=defer();let calls=0;
 const load=async()=>{calls++;await gate.promise;return pair('new')};
 const first=vault.refresh(load),second=vault.refresh(load);assert.equal(first,second);
 gate.resolve();await Promise.all([first,second]);assert.equal(calls,1);assert.equal(saved.token,'refresh-new');assert.equal(vault.access(),'access-new');
});
test('logout wins against an in-flight refresh without reviving cached identity',async()=>{
 const {vault,saved}=fixture(),gate=defer(),started=defer();
 const restoring=vault.refresh(async()=>{started.resolve();await gate.promise;return pair('late')});
 await started.promise;await vault.clear();gate.resolve();await assert.rejects(restoring,SessionEnded);
 assert.equal(vault.access(),'');assert.equal(saved.token,null);assert.equal(saved.user,null);
});
test('a new login cannot be overwritten by the old account refresh',async()=>{
 const {vault,saved}=fixture(),gate=defer(),started=defer();
 const old=vault.refresh(async()=>{started.resolve();await gate.promise;return pair('old')});
 await started.promise;await vault.accept(pair('new'));gate.resolve();await assert.rejects(old,SessionEnded);
 assert.equal(saved.user.id,'new');assert.equal(saved.token,'refresh-new');assert.equal(vault.access(),'access-new');
});
test('failed keychain persistence never exposes an authenticated access token',async()=>{
 let cleared=0,cached='old';const vault=createSessionVault({get:async()=>null,set:async()=>{throw Error('locked')},clear:async()=>{cleared++},cache:async u=>{cached=u}});
 await assert.rejects(vault.accept(pair('new')),/locked/);assert.equal(vault.access(),'');assert.equal(cleared,1);assert.equal(cached,null);
});
test('a late rejected refresh belongs to its old login and cannot sign out the new account',async()=>{
 const {vault,saved}=fixture(),gate=defer(),started=defer();
 const old=vault.refresh(async()=>{started.resolve();await gate.promise;throw Object.assign(Error('unauthorized'),{status:401})});
 await started.promise;await vault.accept(pair('new'));gate.resolve();await assert.rejects(old,SessionEnded);
 assert.equal(vault.access(),'access-new');assert.equal(saved.token,'refresh-new');
});
test('switching accounts starts a separate refresh and an old completion cannot clear its lock',async()=>{
 const {vault,saved}=fixture(),oldGate=defer(),oldStarted=defer(),newGate=defer(),newStarted=defer();
 const old=vault.refresh(async()=>{oldStarted.resolve();await oldGate.promise;return pair('old')});
 await oldStarted.promise;await vault.accept(pair('new'));
 let calls=0;const load=async token=>{calls++;assert.equal(token,'refresh-new');newStarted.resolve();await newGate.promise;return pair('newest')};
 const current=vault.refresh(load);await newStarted.promise;oldGate.resolve();await assert.rejects(old,SessionEnded);
 assert.equal(vault.refresh(load),current);newGate.resolve();await current;
 assert.equal(calls,1);assert.equal(saved.token,'refresh-newest');
});
test('logout during a secure write leaves neither token nor cached user behind',async()=>{
 const gate=defer(),started=defer();let token=null,user=null;
 const vault=createSessionVault({get:async()=>token,set:async t=>{started.resolve();await gate.promise;token=t},clear:async()=>{token=null},cache:async u=>{user=u}});
 const login=vault.accept(pair('new'));await started.promise;const logout=vault.clear();gate.resolve();await assert.rejects(login,SessionEnded);await logout;
 assert.equal(token,null);assert.equal(user,null);assert.equal(vault.access(),'');
});
function syncFixture(){let local={state:emptyStudy(),revision:0},remote=structuredClone(local);const cached=[],puts=[];
 const io={read:()=>local,remote:async()=>structuredClone(remote),put:async s=>{assert.equal(s.revision,remote.revision);puts.push(structuredClone(s));remote={state:structuredClone(s.state),revision:remote.revision+1};return {revision:remote.revision}},apply:s=>{local=s},cache:async s=>{cached.push(structuredClone(s))}};
 return {io,get local(){return local},set local(v){local=v},get remote(){return remote},set remote(v){remote=v},cached,puts};
}
test('a study change during PUT is flushed again before sync completes',async()=>{
 const f=syncFixture(),put=f.io.put,gate=defer(),started=defer();let first=true;
 f.io.put=async s=>{if(first){first=false;started.resolve();await gate.promise}return put(s)};
 const sync=createStudySync(f.io),running=sync();await started.promise;
 f.local={...f.local,state:answer(f.local.state,learningSigns[0].id,false)};gate.resolve();await running;
 assert.equal(f.puts.length,2);assert.deepEqual(f.remote.state,f.local.state);assert.equal(f.cached.at(-1).revision,2);
});
test('offline sync preserves local answers and can retry without erasing them',async()=>{
 const f=syncFixture(),remote=f.io.remote;f.local.state=answer(f.local.state,learningSigns[0].id,false);
 f.io.remote=async()=>{throw Error('offline')};const sync=createStudySync(f.io);await assert.rejects(sync(),/offline/);
 assert.equal(Object.keys(f.local.state.progress).length,1);assert.equal(f.local.revision,0);f.io.remote=remote;await sync();assert.deepEqual(f.remote.state,f.local.state);
});
test('an answer entered while the encrypted cache is saving is flushed before completion',async()=>{
 const f=syncFixture(),cache=f.io.cache,gate=defer(),started=defer();let first=true;
 f.io.cache=async s=>{if(first){first=false;started.resolve();await gate.promise}await cache(s)};
 const running=createStudySync(f.io)();await started.promise;
 f.local={...f.local,state:answer(f.local.state,learningSigns[0].id,false)};
 gate.resolve();await running;
 assert.equal(f.puts.length,2);assert.deepEqual(f.remote.state,f.local.state);
});
test('empty progress with saved shops, hidden shops or a session is not an empty account',async()=>{
 for(const change of [s=>s.saved.push('shop'),s=>s.hidden.push('shop'),s=>s.session={ids:[learningSigns[0].id],index:0,review:false}]){
  const f=syncFixture();change(f.local.state);assert.equal(pristineStudy(f.local.state),false);f.remote={state:emptyStudy(),revision:3};
  await assert.rejects(createStudySync(f.io)(),StudyConflict);assert.equal(f.puts.length,0);
 }
});
test('a pristine installation adopts server data and persists its revision before returning',async()=>{
 const f=syncFixture();f.remote={state:answer(emptyStudy(),learningSigns[0].id,true),revision:5};await createStudySync(f.io)();assert.deepEqual(f.local,f.remote);assert.deepEqual(f.cached.at(-1),f.remote);
});
test('queued syncs use the latest revision instead of racing each other',async()=>{
 const f=syncFixture(),sync=createStudySync(f.io);await Promise.all([sync(),sync(),sync()]);assert.equal(f.local.revision,3);assert.deepEqual(f.puts.map(s=>s.revision),[0,1,2]);
});
test('an answer during initial server-cache adoption is uploaded before completion',async()=>{
 const f=syncFixture(),cache=f.io.cache,gate=defer(),started=defer();let first=true;
 f.remote={state:emptyStudy(),revision:4};
 f.io.cache=async s=>{if(first){first=false;started.resolve();await gate.promise}await cache(s)};
 const running=createStudySync(f.io)();await started.promise;
 f.local={...f.local,state:answer(f.local.state,learningSigns[0].id,true)};
 gate.resolve();await running;assert.deepEqual(f.remote.state,f.local.state);assert.equal(f.remote.revision,5);
});
test('short, vertical and diagonal gestures do not answer; horizontal directions do',()=>{
 for(const [x,y] of [[0,0],[95,0],[-60,1],[30,180],[100,100],[NaN,0]]) assert.equal(swipeIntent(x,y),null);
 assert.equal(swipeIntent(130,10),true);assert.equal(swipeIntent(-130,10),false);
});
test('an app kept open across midnight records the second answer on the new local day',()=>{
 const NativeDate=Date;let now=new NativeDate(2026,9,29,23,59,59).getTime();
 globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}};
 try {let s=answer(emptyStudy(),learningSigns[0].id,false);now+=2000;s=answer(s,learningSigns[0].id,true);assert.equal(s.daily['2026-10-29'].studied,1);assert.equal(s.daily['2026-10-30'].studied,1);assert.equal(dayKey(),'2026-10-30')}finally{globalThis.Date=NativeDate}
});


test('login locale resolves Korean, English, Japanese and unsupported devices without a role signal',async()=>{
  const {resolveLanguage,registrationDraft,chooseAccountRole}=await import('../packages/domain/onboarding.ts');
  for(const [device,expected] of [['ko','ko'],['ko-KR','ko'],['en-US','en'],['ja-JP','ja'],['fr-FR','en'],['zh-CN','en'],[null,'en']]) {
    assert.equal(resolveLanguage('system',device),expected);
    const draft=registrationDraft('system',device);assert.equal(draft.languagePreference,expected);assert.equal(draft.role,undefined);assert.equal(draft.step,0);
  }
  assert.equal(resolveLanguage('ja','ko'),'ja');assert.equal(resolveLanguage('en','ja'),'en');
  const first=registrationDraft('ko','ko');assert.equal(first.role,undefined);
  const business=chooseAccountRole(first,'merchant');assert.equal(business.role,'merchant');assert.equal(business.step,1);
  const back={...business,step:0,name:'Saved shop',nickname:'Owner'};
  const resumed=registrationDraft('en','en',back);assert.equal(resumed.step,0);assert.equal(resumed.name,'Saved shop');
  const learner=chooseAccountRole(resumed,'learner');assert.equal(learner.role,'learner');assert.equal(learner.languagePreference,'en');assert.equal(learner.nickname,'Owner');
  assert.equal(registrationDraft('ja','en',{role:'merchant',nickname:'Saved'}).step,1);
  assert.equal(registrationDraft('ko','ko',{role:'unknown',step:1}).step,0);
});

test('learner language stays English or Japanese across role changes and resumed signup',async()=>{
  const {resolveLearnerLanguage,registrationDraft,chooseAccountRole,registrationDetailsValid}=await import('../packages/domain/onboarding.ts');
  assert.equal(resolveLearnerLanguage('system','ko-KR'),'en');
  assert.equal(resolveLearnerLanguage('system','ja-JP'),'ja');
  assert.equal(resolveLearnerLanguage('ko','ja-JP'),'en');
  const original=registrationDraft('ja','ko');
  const merchant=chooseAccountRole(original,'merchant');assert.equal(merchant.languagePreference,'ko');
  const learner=chooseAccountRole({...merchant,step:0},'learner','ja');assert.equal(learner.languagePreference,'ja');
  const saved={...learner,step:2,nickname:'Mina'};
  const resumed=registrationDraft('ko','ko',saved);assert.equal(resumed.step,2);assert.equal(resumed.languagePreference,'ja');assert.equal(resumed.nickname,'Mina');
  const legacy=registrationDraft('ko','ko',{role:'learner',languagePreference:'ko',step:3,nickname:'Old'});assert.equal(legacy.step,1);assert.equal(legacy.languagePreference,'en');
  assert.equal(registrationDetailsValid({...learner,nickname:' '}),false);
  assert.equal(registrationDetailsValid(saved),true);
  assert.equal(registrationDetailsValid({...merchant,nickname:'Owner',name:'Shop',city:'Seoul'}),false);
  assert.equal(registrationDetailsValid({...merchant,nickname:'Owner',name:'Shop',city:'Seoul',address:'123'}),true);
});
