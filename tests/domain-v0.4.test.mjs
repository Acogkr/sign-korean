import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyStudy,plan,answer,dayKey,learningSigns,canResume,canResumeReview,calendarWeeks,learningCatalog} from '../packages/domain/index.ts';
import {activityColors,contrast} from '../apps/mobile/src/activity-colors.ts';
const food=learningSigns.find(w=>w.topic==='Food').id;
const shop=learningSigns[1].id;
test('an interrupted review retains its order, position and hint after persistence',()=>{
 let s=emptyStudy();s.session={ids:[food,shop],index:0,review:true,topic:'All',hinted:true};
 s=JSON.parse(JSON.stringify(s));assert.equal(canResumeReview(s),true);assert.equal(canResume(s,'All'),false);
 const next=answer(s,food,false);assert.equal(next.session.index,1);assert.equal(canResumeReview(next),true);
 assert.deepEqual(next.session.ids,[food,shop]);assert.equal(canResumeReview(answer(next,shop,true)),false);
 assert.equal(canResumeReview(s,[]),false);
});
test('calendar weeks preserve weekday alignment, leap days and December rollover',()=>{
 for(const month of [new Date(2026,9,1),new Date(2028,1,1),new Date(2026,11,1),new Date(2027,0,1)]){
  const weeks=calendarWeeks(month);assert.ok(weeks.every(w=>w.length===7));
  const days=weeks.flat().filter(Boolean);assert.equal(days.length,new Date(month.getFullYear(),month.getMonth()+1,0).getDate());
  assert.deepEqual(days.map(d=>d.getDate()),Array.from({length:days.length},(_,i)=>i+1));
  weeks.forEach(w=>w.forEach((d,column)=>{if(d)assert.equal(d.getDay(),column)}));
 }
 assert.equal(calendarWeeks(new Date(2028,1,1)).flat().filter(Boolean).length,29);
});
test('every heatmap intensity keeps small numerals above 4.5:1 in both themes',()=>{
 for(const [panel,accent] of [['#ffffff','#2e6953'],['#1d2922','#a1d5b5']]){
  const backgrounds=new Set();
  for(let count=1;count<=30;count++){const c=activityColors(count,panel,accent);assert.ok(contrast(c.background,c.foreground)>=4.5,JSON.stringify({count,...c}));backgrounds.add(c.background)}
  assert.equal(backgrounds.size,4);
 }
});
test('unknown signs can be reviewed immediately, known signs wait until due',()=>{let s=answer(emptyStudy(),food,false);assert.deepEqual(plan(s,'All',true),[food]);s=answer(s,food,true);assert.deepEqual(plan(s,'All',true),[])});
test('category study excludes other categories even when due; Review includes all',()=>{const s=emptyStudy(),shopping={...learningSigns[0],id:'test-shopping',topic:'Shopping'},catalog=[...learningSigns,shopping];s.progress[shopping.id]={level:1,due:1,seen:1};const selected=plan(s,'Food',false,()=>0,catalog);assert.equal(selected.length,Math.min(5,catalog.filter(s=>s.topic==="Food").length));assert.ok(selected.every(id=>catalog.find(w=>w.id===id)?.topic==='Food'));assert.equal(new Set(selected).size,selected.length);assert.deepEqual(plan(s,'Food',true,()=>0,catalog),[shopping.id])});
test('an answer records exactly one study and advances persisted session',()=>{const s=emptyStudy();s.session={ids:[food,shop],index:0,review:false,topic:'All'};const next=answer(s,food,false);assert.equal(s.session.index,0);assert.equal(next.session.index,1);assert.equal(next.daily[dayKey()].studied,1);assert.equal(next.daily[dayKey()].known,0);assert.equal(next.progress[food].level,0)});
test('repeat reviews contribute to review totals',()=>{let s=answer(emptyStudy(),food,false);s=answer(s,food,true);assert.equal(s.daily[dayKey()].studied,2);assert.equal(s.daily[dayKey()].reviewed,1);assert.equal(s.daily[dayKey()].known,1);assert.ok(s.progress[food].due>Date.now())});
test('day key follows the local date without UTC drift',()=>{assert.equal(dayKey(new Date(2026,9,29,0,1)),'2026-10-29')});
test('selected categories never resume unrelated or retired sessions',()=>{const s=emptyStudy();s.session={ids:[food],index:0,review:false,topic:'Food'};assert.equal(canResume(s,'Food'),true);assert.equal(canResume(s,'Shopping'),false);s.session.index=1;assert.equal(canResume(s,'Food'),false);s.session={ids:['A'],index:0,review:false};assert.equal(canResume(s,'All'),false)});
test('random study preserves due priority and shuffles new signs without duplicates',()=>{const s=emptyStudy();s.progress[food]={level:1,due:1,seen:1};const a=plan(s,'All',false,()=>0);const b=plan(s,'All',false,()=>0.99);assert.equal(a[0],food);assert.equal(b[0],food);assert.notDeepEqual(a,b);assert.equal(new Set(a).size,a.length);assert.ok(a.length<=6);assert.ok(a.every(id=>learningSigns.some(w=>w.id===id)))});
test('old demo progress is preserved without reassigning a different word',()=>{const s=emptyStudy();s.progress.A={level:5,due:1,seen:10};const next=answer(s,food,true);assert.deepEqual(next.progress.A,s.progress.A);assert.ok(!plan(next).includes('A'))});
test('full-sign cards preserve photographed names instead of isolated vocabulary',()=>{
 assert.deepEqual(learningSigns.slice(0,2).map(s=>s.ko),["里門 설농탕","남경미락"]);
 assert.ok(learningSigns.every(s=>!s.id.startsWith("pt-sign-")));
 for(const s of learningSigns){assert.ok(s.shopName);assert.ok(s.offerings_en);assert.ok(s.offerings_ja);assert.equal(s.shopId,undefined)}
 const study=emptyStudy();study.progress['pt-fruit-2005']={level:6,due:1,seen:20};
 assert.ok(plan(study,'Food').includes('kr-seoul-imun-2024-v1'));
 assert.ok(!plan(study).some(id=>id.includes('2005')));
 study.session={ids:['pt-fruit-2005'],index:0,review:false};assert.equal(canResume(study,'All'),false);
 assert.equal(study.progress['pt-fruit-2005'].level,6);
});
test('registered sign relation is explicit, can be hidden, and never inferred from a name',()=>{
 const shop={id:'merchant-1',name:'대명슈퍼',business_registered:true,learning_id:'shop:merchant-1:abc',photo_id:'photo-1',sign_text:'우리 가게 식당',offerings_ko:'식사',offerings_en:'Meals',offerings_ja:'お食事',word_id:'B'};
 const catalog=learningCatalog([shop]);const business=catalog.find(s=>s.shopId);assert.equal(business.shopId,shop.id);assert.equal(business.ko,'우리 가게 식당');
 assert.equal(catalog.find(s=>s.id===learningSigns[0].id).shopId,undefined);
 assert.equal(learningCatalog([shop],[shop.id]).length,learningSigns.length);
 assert.equal(learningCatalog([{...shop,business_registered:false}]).length,learningSigns.length);
 assert.equal(learningCatalog([{...shop,offerings_ja:''}]).length,learningSigns.length);
 const state=emptyStudy();state.session={ids:[business.id],index:0,review:false,topic:'Food'};
 assert.equal(canResume(state,'Food',catalog),true);assert.equal(canResume(state,'Food'),false);
 assert.ok(plan(state,'Food',false,()=>0,[business]).includes(business.id));
});
test('every active sign has a bundled, hash-verified real photo and provenance',async()=>{
 const fs=await import('node:fs');const crypto=await import('node:crypto');
 const catalogs=['pyeongtaek','nationwide'].map(name=>({name,base:new URL('../content/'+name+'/',import.meta.url),manifest:JSON.parse(fs.readFileSync(new URL('../content/'+name+'/manifest.json',import.meta.url),'utf8'))}));
 for(const w of [...learningSigns,...catalogs.flatMap(c=>c.manifest.demoSigns||[])]){
  const entry=catalogs.find(c=>c.manifest.photos.some(p=>p.key===w.photo));assert.ok(entry,w.id+' photo missing');
  const p=entry.manifest.photos.find(p=>p.key===w.photo),source=entry.manifest.sources.find(s=>s.key===p.source);assert.ok(source.author);
  if(entry.name==='nationwide'){
   assert.match(source.captured,/^202[456]-/);assert.match(source.license,/^CC/);assert.equal(source.commercialUseApproved,true);
   assert.match(source.sourcePage,/^https:\/\/commons\.wikimedia\.org\//);assert.ok(source.locationKo);assert.ok(source.locationJa);
   assert.ok(p.region.x+p.region.width<=p.region.sourceWidth);assert.ok(p.region.y+p.region.height<=p.region.sourceHeight);
  }else{assert.equal(source.captured,null);assert.equal(source.commercialUseApproved,false);assert.ok(source.published>='2025-01-01')}
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL(source.original,entry.base))).digest('hex'),source.sha256);
  assert.ok(fs.statSync(new URL('../apps/mobile/assets/'+entry.name+'/'+w.photo+'.jpg',import.meta.url)).size>1000);
 }
});
