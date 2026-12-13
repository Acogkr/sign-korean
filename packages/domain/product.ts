import type { LearningSign, Study } from "./index";

export type MenuItem = { nameKo: string; nameEn: string; nameJa: string; priceKrw: number; available: boolean };
export type PublicationDraft = {
 name: string; city: string; address: string; photoId: string | null; rightsConfirmed: boolean;
 signText: string; signMeaningEn: string; signMeaningJa: string; offeringsKo: string; offeringsEn: string; offeringsJa: string;
 descriptionKo: string; descriptionEn: string; descriptionJa: string;
 menuItems?: MenuItem[];
};
export function publicationMissing(f: PublicationDraft): string[] {
 const missing: string[] = [];
 for (const [key,label] of [["name","가게 이름"],["city","지역"],["address","주소"]] as const) if(!f[key].trim()) missing.push(label);
 if(!f.photoId) missing.push("간판 사진");
 if(!f.rightsConfirmed) missing.push("사진 게시 권한 확인");
 if(!/[가-힣]/.test(f.signText)) missing.push("사진 속 한글 문구");
 if(!f.signMeaningEn?.trim()) missing.push("영어 간판 뜻");
 if(!f.signMeaningJa?.trim()) missing.push("일본어 간판 뜻");
 for(const [suffix,label] of [["Ko","한국어"],["En","영어"],["Ja","일본어"]] as const) {
  if(!f[`offerings${suffix}`].trim()) missing.push(`${label} 판매 품목`);
  if(!f[`description${suffix}`].trim()) missing.push(`${label} 가게 소개`);
 }
 if(f.menuItems?.some(m=>!m.nameKo.trim() || !Number.isInteger(m.priceKrw) || m.priceKrw<0 || m.priceKrw>10000000)) missing.push("메뉴 이름·가격");
 return missing;
}
export type SessionResult = { id: string; known: boolean; hinted?: boolean; wasKnown: boolean };
export function sessionSummary(results: SessionResult[]) {
 const unique = [...new Map(results.map(r=>[r.id,r])).values()];
 return { known: unique.filter(r=>r.known), difficult: unique.filter(r=>!r.known), assisted: unique.filter(r=>r.hinted), improved: unique.filter(r=>r.known&&!r.wasKnown&&!r.hinted) };
}
export function practicePlan(study: Study, topic: string, catalog: LearningSign[]): string[] {
 return catalog.filter(w=>(topic==="All"||w.topic===topic)&&study.progress[w.id])
  .sort((a,b)=>study.progress[a.id].level-study.progress[b.id].level || study.progress[a.id].due-study.progress[b.id].due).slice(0,5).map(w=>w.id);
}
export type CustomerReview = { id: string; nickname: string; rating: number; body: string; language: string; updated_at: number; status?: string; revision?: number; moderation_note?: string };
export type ReviewPage = { count: number; average: number | null; items: CustomerReview[]; mine: CustomerReview | null };
