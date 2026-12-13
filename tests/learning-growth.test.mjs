import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyStudy,plan,answer,canResume,learningSigns,dayKey} from '../packages/domain/index.ts';
import {DAY,endCheck,cityOf,regionCatalog,readingCheck,checkPlan,weeklySummary,nextProgress} from '../packages/domain/learning-growth.ts';
import {applyOperation,normalizeStudy,recordCheck} from '../packages/domain/study-state.ts';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {restorePublicTrial,hintPublicTrial,answerPublicTrial} from '../packages/domain/public-trial.ts';
import {loadPublicShopPages,shopIdsForSigns} from '../packages/domain/public-shops.ts';
test('public trial keeps assistance across close, reload and the next answer',()=>{
 const start={ids:['one','two'],answers:[],region:'제주'};
 const restored=restorePublicTrial(JSON.stringify(hintPublicTrial(start)));
 assert.equal(restored.hinted,true);
 const answered=answerPublicTrial(restored,true);
 assert.deepEqual(answered.answers,[{known:true,hinted:true}]);assert.equal(answered.hinted,false);
 const finished=answerPublicTrial(restorePublicTrial(JSON.stringify(answered)),false);
 assert.deepEqual(finished.answers,[{known:true,hinted:true},{known:false,hinted:false}]);
 assert.equal(answerPublicTrial(finished,true),finished);
});
test('public trial restores earlier formats and rejects malformed stored answers',()=>{
 const old={ids:['one'],answers:[{known:true,hinted:false}],region:'All'};
 assert.equal(restorePublicTrial(JSON.stringify(old)).hinted,false);
 for(const input of [{...old,answers:[null]},{...old,ids:['one','one']},{...old,hinted:'false'},{...old,answers:[...old.answers,...old.answers]}])assert.equal(restorePublicTrial(JSON.stringify(input)),null);
 assert.equal(restorePublicTrial('broken'),null);
});
test('public web catalog includes listings and regions beyond the first 50 shops',async()=>{
 const all=Array.from({length:51},(_,i)=>({id:String(i).padStart(36,'0'),city:i===50?'부산':'서울'})),seen=[];
 const shops=await loadPublicShopPages(async path=>{seen.push(path);return path.endsWith('after=')?all.slice(0,50):all.slice(50)});
 assert.equal(shops.length,51);assert.equal(shops.at(-1).city,'부산');assert.equal(seen.length,2);
 assert.equal(seen[1],'/shops?after='+all[49].id);
});
test('catalog recovers remembered listings directly and does not loop on a repeated page',async()=>{
 const page=Array.from({length:50},(_,i)=>({id:String(i).padStart(36,'0')})),remembered='f'.repeat(36),calls=[];
 const shops=await loadPublicShopPages(async path=>{calls.push(path);return path.includes('ids=')?[{id:remembered}]:page},[remembered,remembered,'invalid']);
 assert.equal(calls.length,3);assert.equal(shops.length,51);assert.equal(calls[2],'/shops?ids='+remembered);
 assert.deepEqual(shopIdsForSigns(['builtin','shop:'+remembered+':content']),[remembered]);
});
const sign=learningSigns.find(s=>s.photo==='incheon-post');
test('regions normalize old English cities and Pyeongtaek offline IDs',()=>{
 assert.equal(cityOf({id:'x',city:'Seoul, South Korea'}),'서울');assert.equal(cityOf({id:'pt-example'}),'평택');
 assert.ok(regionCatalog(learningSigns,'인천').every(s=>s.city==='인천'));
});
test('a regional category set includes at most five matching signs',()=>{
 const ids=plan(emptyStudy(),'Transport',false,()=>.4,learningSigns,'대전');
 assert.ok(ids.length>0&&ids.length<=5);assert.ok(ids.every(id=>learningSigns.some(s=>s.id===id&&s.topic==='Transport'&&s.city==='대전')));
});
test('large review backlogs are split without losing the remaining queue',()=>{
 const s=emptyStudy();learningSigns.forEach((w,i)=>s.progress[w.id]={level:0,due:i,seen:1});
 assert.equal(plan(s,'All',true).length,5);assert.equal(plan(s,'All',true,Math.random,learningSigns,'All',2000).length,learningSigns.length);
 for(const id of plan(s,'All',true))s.progress[id]=nextProgress(s.progress[id],Date.now(),true);
 assert.equal(plan(s,'All',true,Math.random,learningSigns,'All',2000).length,learningSigns.length-5);
});
test('due work cannot be displaced by newly added merchant signs',()=>{
 const s=emptyStudy();learningSigns.slice(0,6).forEach((w,i)=>s.progress[w.id]={level:1,due:i+1,seen:1});
 assert.deepEqual(plan(s,'All',false,()=>.3,learningSigns),learningSigns.slice(0,5).map(w=>w.id));
});
test('resuming a set honors its region and never treats a memory check as a swipe set',()=>{
 const s={...emptyStudy(),session:{ids:[sign.id],index:0,review:false,region:'인천'}};
 assert.equal(canResume(s,'All',learningSigns,'서울'),false);assert.equal(canResume(s,'All',learningSigns,'인천'),true);
 s.session.check=true;assert.equal(canResume(s,'All',learningSigns,'인천'),false);
});
test('hinted known answers keep a short interval; rapid repeats cannot inflate levels',()=>{
 const at=Date.now(),p={level:4,due:at,seen:5,lastAt:at-DAY};
 const assisted=nextProgress(p,at,true,true);assert.equal(assisted.level,1);assert.equal(assisted.due,at+DAY);
 const repeated=nextProgress(assisted,at+1000,true);assert.equal(repeated.level,1);
 assert.equal(nextProgress(repeated,at+DAY+1000,true).level,2);
});
test('listening during a swipe is retained as assistance and clears for the next card',()=>{
 const s={...emptyStudy(),session:{ids:[sign.id,'next'],index:0,review:false,listened:true}};
 const n=answer(s,sign.id,true);assert.equal(n.daily[dayKey()].assisted,1);assert.equal(n.session.results[0].hinted,true);assert.equal(n.session.listened,false);
});
test('memory checks wait at least one day and do not repeat on the same day',()=>{
 const at=Date.now(),s=emptyStudy();s.progress[sign.id]={level:1,due:at,seen:1,lastAt:at-DAY+1};
 assert.deepEqual(checkPlan(s,[sign],at),[]);s.progress[sign.id].lastAt--;assert.deepEqual(checkPlan(s,[sign],at),[sign.id]);
 s.checks={[sign.id]:{at:at-1000,studyAt:at-DAY,photoKey:sign.photo,correct:true,hinted:false}};assert.deepEqual(checkPlan(s,[sign],at),[]);
});
test('meaning options and already answered feedback survive closing and restoring',()=>{
 const question=readingCheck(sign,()=>.2),s={...emptyStudy(),session:{id:'session-one',ids:[sign.id],index:0,review:false,check:true,question,feedback:{choice:question.correct,correct:true}}};
 const restored=normalizeStudy(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored.session.question,question);assert.deepEqual(restored.session.feedback,s.session.feedback);
 assert.throws(()=>normalizeStudy({...s,session:{...s.session,feedback:{choice:9,correct:true}}}),/invalid_study/);
});
test('only delayed unaided checks count toward the retention summary',()=>{
 const at=Date.now(),s=emptyStudy();s.progress[sign.id]={level:1,due:at,seen:1,lastAt:at-DAY};
 const op={id:'meaning-check-0001',kind:'check',target:sign.id,at,day:dayKey(),value:true,photoKey:sign.photo,reviewed:true};
 const normal=applyOperation(s,op);assert.equal(normal.daily[dayKey()].correct,1);assert.equal(normal.checks[sign.id].studyAt,at-DAY);
 const hinted=applyOperation(s,{...op,hinted:true});assert.equal(hinted.daily[dayKey()].checked,0);assert.equal(hinted.daily[dayKey()].assisted,1);
 const tooEarly=applyOperation({...s,progress:{[sign.id]:{...s.progress[sign.id],lastAt:at-1000}}},op);assert.equal(tooEarly.daily[dayKey()].checked,0);
});
test('a memory answer uses the normal durable outbox and advances no hidden session state',()=>{
 const s=emptyStudy();s.progress[sign.id]={level:1,due:0,seen:1,lastAt:Date.now()-2*DAY};s.session={ids:[sign.id],index:0,review:false,check:true,question:readingCheck(sign)};
 const n=recordCheck(s,sign.id,true,'check-stable-event-01',sign.photo);assert.equal(n.pending.length,1);assert.equal(n.pending[0].kind,'check');assert.equal(n.session.index,0);assert.equal(n.daily[dayKey()].checked,1);
});
test('rolling summaries include seven local dates across a month boundary',()=>{
 const s=emptyStudy();for(const day of ['2026-10-25','2026-10-26','2026-11-01'])s.daily[day]={studied:3,known:2,reviewed:1,assisted:1,checked:1,correct:1};
 assert.deepEqual(weeklySummary(s,new Date(2026,10,1,0,1)),{days:2,studied:6,assisted:2,checked:2,correct:2});
});
test('invalid extra counters and malformed memory questions are rejected',()=>{
 assert.throws(()=>normalizeStudy({daily:{'2026-10-30':{studied:1,known:1,reviewed:0,checked:1,correct:2}}}),/invalid_study/);
 assert.throws(()=>normalizeStudy({...emptyStudy(),session:{ids:['a'],index:0,review:false,check:true}}),/invalid_study/);
});
test('all added photos are original licensed 2025 captures with reproducible web assets',()=>{
 const root=new URL('../',import.meta.url),manifest=JSON.parse(readFileSync(new URL('content/nationwide/manifest.json',root),'utf8'));
 for(const key of ['seoul-yonggeumok','seoul-jinachun','gangneung-police','daejeon-wolpyeong','gwangju-airport']){
  const source=manifest.sources.find(s=>s.key===key);assert.equal(source.captured.slice(0,4),'2025');assert.ok(source.commercialUseApproved&&source.unchanged);
  const bytes=readFileSync(new URL('content/nationwide/'+source.original,root));assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);
  assert.ok(existsSync(new URL('apps/business-web/public/signs/'+key+'.jpg',root)));
 }
 assert.equal(manifest.demoSigns.length,5);
});

test('the library check uses a different licensed photograph of the same lettering',()=>{const library=learningSigns.find(s=>s.photo==='jeonju-library');const q=readingCheck(library);assert.equal(q.photo,'jeonju-library-check');assert.notEqual(q.photo,library.photo);assert.equal(q.options[q.correct].en,'Library');});
import {prepareStudyForLogout} from '../apps/mobile/src/logout-study.ts';
test('sign-out preserves encrypted study instead of forcing renewed consent',async()=>{
 let synced=0,saved=0;const keep=await prepareStudyForLogout({requiresConsent:true,sync:async()=>{synced++},preserve:async()=>{saved++},isConsentError:()=>false});assert.equal(keep,true);assert.equal(synced,0);assert.equal(saved,1);
});
test('consent changing during sign-out preserves the outbox; ordinary sync failure does not erase it',async()=>{
 let saved=0;const io={requiresConsent:false,sync:async()=>{throw Error('consent_required')},preserve:async()=>{saved++},isConsentError:e=>e.message==='consent_required'};
 assert.equal(await prepareStudyForLogout(io),true);assert.equal(saved,1);
 await assert.rejects(()=>prepareStudyForLogout({...io,sync:async()=>{throw Error('offline')}}),/offline/);assert.equal(saved,1);
});

test('ending an optional check counts answered items only and preserves recorded work',()=>{const s={...emptyStudy(),session:{ids:['one','two'],index:0,check:true,review:false,feedback:{choice:1,correct:true},results:[]}};const done=endCheck(s);assert.equal(done.session.results.length,1);assert.equal(done.session.index,2);assert.equal(endCheck(done).session.results.length,1);assert.deepEqual(done.daily,{});});
