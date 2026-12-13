import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationMissing,sessionSummary,practicePlan} from '../packages/domain/product.ts';
import {emptyStudy,answer,learningSigns} from '../packages/domain/index.ts';
import {normalizeStudy} from '../packages/domain/study-state.ts';
const complete={name:'Cafe',city:'Pyeongtaek',address:'Address',photoId:'photo',rightsConfirmed:true,signText:'커피',signMeaningEn:'Coffee',signMeaningJa:'コーヒー',offeringsKo:'커피',offeringsEn:'Coffee',offeringsJa:'コーヒー',descriptionKo:'소개',descriptionEn:'About',descriptionJa:'紹介'};
test('publication checklist catches each missing locale and Korean lettering',()=>{
 assert.deepEqual(publicationMissing(complete),[]);
 assert.deepEqual(publicationMissing({...complete,signMeaningEn:'',signMeaningJa:'  '}),['영어 간판 뜻','일본어 간판 뜻']);
 assert.deepEqual(publicationMissing({...complete,descriptionJa:'  ',offeringsEn:'',signText:'Coffee'}),['사진 속 한글 문구','영어 판매 품목','일본어 가게 소개']);
 assert.ok(publicationMissing({...complete,menuItems:[{nameKo:'',priceKrw:NaN}]}).includes('메뉴 이름·가격'));
});
test('session result survives normalization and distinguishes changed answers from prior recall',()=>{
 const s=emptyStudy();s.session={ids:['a','b'],index:0,review:false};s.progress.b={level:2,due:1,seen:2};
 const result=answer(answer(s,'a',true),'b',false);const summary=sessionSummary(normalizeStudy(result).session.results);
 assert.equal(summary.improved.length,1);assert.deepEqual(summary.difficult.map(r=>r.id),['b']);assert.equal(result.daily[Object.keys(result.daily)[0]].studied,2);
 assert.equal(sessionSummary([...result.session.results,{id:'a',known:false,wasKnown:false}]).known.length,0);
});
test('free practice offers only studied published signs in the chosen category',()=>{
 const s=emptyStudy();s.progress[learningSigns[0].id]={level:1,due:100,seen:1};s.progress.retired={level:0,due:1,seen:2};
 assert.deepEqual(practicePlan(s,'All',learningSigns),[learningSigns[0].id]);assert.deepEqual(practicePlan(s,'Shopping',learningSigns),[]);
 const before=JSON.stringify(s);practicePlan(s,'All',learningSigns);assert.equal(JSON.stringify(s),before);
});
