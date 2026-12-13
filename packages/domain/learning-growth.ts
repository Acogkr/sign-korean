import type { Language, LearningSign, Study } from "./index";

export const DAY = 86400000;
export const regions = [
  ["All", "Anywhere", "全国", "전국"], ["서울", "Seoul", "ソウル", "서울"],
  ["부산", "Busan", "釜山", "부산"], ["제주", "Jeju", "済州", "제주"],
  ["평택", "Pyeongtaek", "平沢", "평택"], ["인천", "Incheon", "仁川", "인천"],
  ["대전", "Daejeon", "大田", "대전"], ["전주", "Jeonju", "全州", "전주"],
  ["강릉", "Gangneung", "江陵", "강릉"], ["청주", "Cheongju", "清州", "청주"],
  ["대구", "Daegu", "大邱", "대구"], ["광주", "Gwangju", "光州", "광주"],
] as const;
export function cityOf(sign: Pick<LearningSign, "city"|"id">): string {
  const raw = sign.city || (sign.id.startsWith("pt-") ? "평택" : "");
  return regions.find(r=>r[0]!=="All" && (raw.includes(r[0]) || raw.toLowerCase().includes(r[1].toLowerCase())))?.[0] || raw;
}
export function regionLabel(region: string, lang: Language) {
  return regions.find(r=>r[0]===region)?.[lang==="ja"?2:lang==="ko"?3:1] || region;
}
export function regionCatalog(catalog: LearningSign[], region: string) {
  return region==="All" ? catalog : catalog.filter(w=>cityOf(w)===region);
}
export function availableRegions(catalog: LearningSign[]) {
  return ["All", ...new Set(catalog.map(cityOf).filter(Boolean))];
}
export type CheckResult = { at:number; correct:boolean; hinted:boolean; studyAt:number; photoKey:string };
export type ReadingCheck = { key:string; correct:number; options:{en:string;ja:string;ko:string}[]; photo?:string };
const option = (en:string,ja:string,ko:string)=>({en,ja,ko});
const bank: Record<string, {answer:ReturnType<typeof option>; alternatives:ReturnType<typeof option>[]}> = {
  "seoul-yonggeumok": {answer:option("Yonggeumok","ヨングムオク","용금옥"),alternatives:[option("Jinachun","チナチュン","진아춘"),option("Andongjang","アンドンジャン","안동장")]},
  "seoul-jinachun": {answer:option("Jinachun","チナチュン","진아춘"),alternatives:[option("Yonggeumok","ヨングムオク","용금옥"),option("Ogada","オガダ","오가다")]},
  "gangneung-police": {answer:option("Police","警察","경찰"),alternatives:[option("Post office","郵便局","우체국"),option("Library","図書館","도서관")]},
  "daejeon-wolpyeong": {answer:option("Wolpyeong","ウォルピョン","월평"),alternatives:[option("Seoul","ソウル","서울"),option("Gwangju","光州","광주")]},
  "gwangju-airport": {answer:option("Gwangju","光州（クァンジュ）","광주"),alternatives:[option("Busan","釜山","부산"),option("Incheon","仁川","인천")]},
  "seoul-imun": {answer:option("Beef bone soup","ソルロンタン","설렁탕"),alternatives:[option("Grilled pork","豚肉の焼肉","돼지고기구이"),option("Rice cakes","餅","떡")]},
  "busan-naeho": {answer:option("Cold noodles","冷麺","냉면"),alternatives:[option("Grilled fish","焼き魚","생선구이"),option("Fried chicken","フライドチキン","치킨")]},
  "seoul-crafts": {answer:option("Traditional Korean crafts shop","韓国伝統工芸品店","한국 전통 공예품 매장"),alternatives:[option("Bookshop","書店","서점"),option("Bicycle repair shop","自転車修理店","자전거 수리점")]},
  "cheongju-bus": {answer:option("Intercity bus stop","市外バス停留所","시외버스 정류소"),alternatives:[option("Metro entrance","地下鉄入口","지하철 입구"),option("Taxi stand","タクシー乗り場","택시 승강장")]},
  "incheon-sorae": {answer:option("Fish market","魚市場","어시장"),alternatives:[option("Flower market","花市場","꽃시장"),option("Clothes market","衣料品市場","의류시장")]},
  "incheon-post": {answer:option("Post office","郵便局","우체국"),alternatives:[option("Library","図書館","도서관"),option("Police station","警察署","경찰서")]},
  "daejeon-metro": {answer:option("Metro entrance","地下鉄入口","도시철도 입구"),alternatives:[option("Bus terminal","バスターミナル","버스터미널"),option("Car park exit","駐車場出口","주차장 출구")]},
  "jeonju-library": {answer:option("Library","図書館","도서관"),alternatives:[option("Bookshop","書店","서점"),option("Museum","博物館","박물관")]},
  "seoul-andongjang": {answer:option("Andongjang","アンドンジャン","안동장"),alternatives:[option("Ogada","オガダ","오가다"),option("Naeho Naengmyeon","ネホネンミョン","내호냉면")]},
  "seoul-ogada": {answer:option("Ogada","オガダ","오가다"),alternatives:[option("Andongjang","アンドンジャン","안동장"),option("Gongye Nara","コンイェナラ","공예나라")]},
};
export function readingCheck(sign: LearningSign, random = Math.random): ReadingCheck | undefined {
  const row=bank[sign.photo || ""];
  if(!row)return;
  const options=[row.answer,...row.alternatives];
  for(let i=options.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[options[i],options[j]]=[options[j],options[i]];}
  const photo=sign.photo==="jeonju-library"?"jeonju-library-check":sign.photo!;
  return {key:photo,photo,correct:options.indexOf(row.answer),options};
}
export function checkPlan(study: Study, catalog: LearningSign[], now=Date.now()) {
  return catalog.filter(w=>{
    const p=study.progress[w.id],previous=study.checks?.[w.id];
    return !!p?.lastAt && now-p.lastAt>=DAY && (!previous || now-previous.at>=DAY) && !!bank[w.photo||""];
  }).sort((a,b)=>(study.checks?.[a.id]?.at||0)-(study.checks?.[b.id]?.at||0)).slice(0,3).map(w=>w.id);
}
export function weeklySummary(study: Study, now=new Date()) {
  const dates=Array.from({length:7},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()-i);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;});
  const days=dates.map(d=>study.daily[d]).filter(Boolean);
  return {days:days.filter(d=>d.studied>0).length,studied:days.reduce((n,d)=>n+d.studied,0),assisted:days.reduce((n,d)=>n+(d.assisted||0),0),checked:days.reduce((n,d)=>n+(d.checked||0),0),correct:days.reduce((n,d)=>n+(d.correct||0),0)};
}
export function nextProgress(previous: Study["progress"][string] | undefined, at:number, known:boolean, hinted=false) {
  const tooSoon=!!previous?.lastAt && at-previous.lastAt<6*3600000;
  const level=!known ? 0 : hinted ? 1 : tooSoon ? Math.max(1,previous?.level||0) : Math.min(6,(previous?.level||0)+1);
  return {level,due:at+(known ? [1,1,3,7,14,30,60][level]*DAY : 600000),seen:(previous?.seen||0)+1,firstAt:previous?.firstAt||at,lastAt:at};
}
export function endCheck(study:Study):Study {
 const s=study.session;if(!s?.check)return study;
 const results=[...(s.results||[])];
 if(s.feedback&&s.index<s.ids.length)results.push({id:s.ids[s.index],known:s.feedback.correct,hinted:!!(s.listened||s.hinted),wasKnown:false});
 return {...study,session:{...s,index:s.ids.length,feedback:undefined,question:undefined,results}};
}
