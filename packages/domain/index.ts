import { cityOf, nextProgress } from "./learning-growth.ts";
import { nationwideSigns } from "./nationwide-signs.ts";
export type LearningSign = {
  id: string; ko: string; shopName: string; en: string; ja: string;
  offerings_ko: string; offerings_en: string; offerings_ja: string;
  topic: string; photo?: string; shopId?: string; demo?: boolean; city?: string;
};
// Full-sign reading starts a new history; knowing a word is not reading a sign.
// Transcribe only visible Korean lettering. Retired images keep their old IDs.
// Unlicensed Pyeongtaek samples are retired; their saved progress is retained.
export const learningSigns: LearningSign[] = [...nationwideSigns];
export const studyTopics = ["All", "Food", "Shopping", "Transport", "Everyday"];
export function learningCatalog(shops: Shop[] = [], hidden: string[] = []): LearningSign[] {
  return [...learningSigns, ...shops.filter(s => s.business_registered === true && !!s.learning_id && !!s.photo_id && !!s.sign_text && !!s.offerings_ko && !!s.offerings_en && !!s.offerings_ja && !hidden.includes(s.id)).map(s => ({
    id: s.learning_id!, shopId: s.id, ko: s.sign_text!, shopName: s.name, demo: s.demo, city: s.city, photo: s.demo ? s.demo_photo_key : undefined,
    en: s.sign_meaning_en || "Translation not available yet", ja: s.sign_meaning_ja || "翻訳は準備中です", offerings_ko: s.offerings_ko!, offerings_en: s.offerings_en!, offerings_ja: s.offerings_ja!,
    topic: s.word_id === "B" ? "Food" : s.word_id === "D" ? "Shopping" : s.word_id === "C" ? "Transport" : "Everyday",
  }))];
}

export type Language = "en" | "ja" | "ko";
export type User = {
  id: string;
  email: string;
  nickname: string;
  role: "pending" | "learner" | "merchant" | "admin";
  languagePreference: string;
  onboardingComplete: boolean;
  privacyVersion: string;
  businessVersion: string;
  analyticsConsent: boolean;
  profileRevision: number;
  canModerate?: boolean;
  requiredConsents?: string[];
};
export type Shop = {
  demo?: boolean;
  menu_items?: import("./product").MenuItem[];
  sign_text?: string;
  sign_meaning_en?: string;
  sign_meaning_ja?: string;
  offerings_ko?: string;
  offerings_en?: string;
  offerings_ja?: string;
  learning_id?: string;
  business_registered?: boolean;
  id: string;
  name: string;
  city: string;
  address: string;
  description_ko: string;
  description_en: string;
  description_ja: string;
  hours: string;
  website: string;
  word_id: string;
  photo_id: string | null;
  demo_photo_key?: string;
  rights_confirmed: boolean;
  status: string;
  review_note: string;
  revision: number;
};
export type Terms = {
  kind: string;
  version: string;
  documentHash: string;
  language: string;
  title: string;
  sections: { title: string; body: string }[];
};
export type Dashboard = {
  uniqueReach?: number; qualifiedImpressions?: number; uniqueActions?: Record<string,number>; bySurface?: Record<string,number>; measurementVersion?: number;
  totals: Record<string, number>;
  daily: { date: string; count: number }[];
  shops: Shop[];
  campaigns: { id: string; shop_id: string; status: string; product: string }[];
  periodDays: number;
  periodStart: string;
  periodEnd: string;
  selectedShopId?: string;
  byShop?: { id: string; name: string; uniqueReach?: number; qualifiedImpressions?: number; totals: Record<string, number> }[];
  paymentsEnabled: boolean;
};
export type Draft = {
  flowVersion?: number;
  step?: number;
  nickname?: string;
  role?: string;
  languagePreference?: string;
  name?: string;
  city?: string;
  address?: string;
  wordId?: string;
};
export const words = [
  { id: "A", ko: "약국", en: "pharmacy", ja: "薬局", topic: "Everyday" },
  {
    id: "B",
    ko: "식당",
    en: "restaurant",
    ja: "食堂・レストラン",
    topic: "Food",
  },
  { id: "C", ko: "출구", en: "exit", ja: "出口", topic: "Transport" },
  {
    id: "D",
    ko: "편의점",
    en: "convenience store",
    ja: "コンビニ",
    topic: "Shopping",
  },
  { id: "E", ko: "화장실", en: "restroom", ja: "トイレ", topic: "Everyday" },
];
export type Progress = { level: number; due: number; seen: number; firstAt?: number; lastAt?: number };
export type Study = {
  progress: Record<string, Progress>;
  daily: Record<string, { studied: number; known: number; reviewed: number; assisted?: number; checked?: number; correct?: number }>;
  checks?: Record<string, import("./learning-growth").CheckResult>;
  saved: string[];
  hidden: string[];
  session?: { check?: boolean; question?: import("./learning-growth").ReadingCheck; feedback?: { choice: number; correct: boolean }; region?: string; listened?: boolean; practice?: boolean; results?: import("./product").SessionResult[]; id?: string; ids: string[]; index: number; hinted?: boolean; review: boolean; topic?: string };
};
export const emptyStudy = (): Study => ({
  progress: {},
  daily: {},
  saved: [],
  hidden: [],
});
export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function plan(study: Study, topic = "All", reviewOnly = false, random = Math.random, catalog: LearningSign[] = learningSigns, region = "All", limit = 5) {
  const time = Date.now();
  const selected = catalog.filter(w=>(reviewOnly || topic === "All" || w.topic===topic) && (reviewOnly || region === "All" || cityOf(w)===region));
  const due = selected.filter(w=>study.progress[w.id] && (study.progress[w.id].due<=time || (reviewOnly && study.progress[w.id].level===0)))
    .sort((a,b)=>study.progress[a.id].due-study.progress[b.id].due);
  if(reviewOnly)return due.slice(0,limit).map(w=>w.id);
  const fresh = selected.filter(w=>!study.progress[w.id]);
  for(let i=fresh.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[fresh[i],fresh[j]]=[fresh[j],fresh[i]];}
  const reviewSlots=due.length>=limit ? limit : Math.min(3,due.length);
  const first=due.slice(0,reviewSlots),newItems=fresh.slice(0,limit-first.length);
  return [...first,...newItems,...due.slice(reviewSlots,reviewSlots+limit-first.length-newItems.length)].map(w=>w.id);
}
export function canResume(study: Study, topic: string, catalog: LearningSign[] = learningSigns, region = "All") {
  const s = study.session;
  return !!s && !s.review && !s.check && (s.region || "All") === region && (s.topic || "All") === topic &&
    s.index < s.ids.length &&
    s.ids.slice(s.index).every(id => catalog.some(w => w.id === id));
}
export function canResumeReview(study: Study, catalog: LearningSign[] = learningSigns) {
  const s = study.session;
  return !!s?.review && s.index < s.ids.length &&
    s.ids.slice(s.index).every(id => catalog.some(w => w.id === id));
}
export function calendarWeeks(month: Date): (Date | null)[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: Math.ceil((first.getDay() + count) / 7) * 7 }, (_, i) => {
    const day = i - first.getDay() + 1;
    return day < 1 || day > count ? null : new Date(month.getFullYear(), month.getMonth(), day);
  });
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export function answer(study: Study, word: string, known: boolean, at = Date.now()): Study {
  const next = JSON.parse(JSON.stringify(study)) as Study;
  const p = next.progress[word];
  const hinted=!!(study.session?.hinted || study.session?.listened);
  next.progress[word] = nextProgress(p,at,known,hinted);
  const key = dayKey(new Date(at));
  const daily = next.daily[key] || { studied: 0, known: 0, reviewed: 0 };
  daily.studied++;
  if (known) daily.known++;
  if (p) daily.reviewed++;
  if (hinted) daily.assisted=(daily.assisted||0)+1;
  next.daily[key] = daily;
  if (next.session)
    next.session = {
      ...next.session,
      index: next.session.index + 1,
      hinted: false,
      listened: false,
      results: [...(next.session.results || []), { id: word, known, hinted, wasKnown: (p?.level || 0) > 0 }],
    };
  return next;
}
export const statusText: Record<string, string> = {
  draft: "작성 중",
  pending: "심사 중",
  approved: "게시 중",
  rejected: "수정 필요",
  paused: "일시 중지",
  active: "진행 중",
  expired: "종료",
  awaiting_payment: "결제 대기",
};
export const errorText = (code: string, lang: Language = "ko") => {
  const ko: Record<string, string> = {
    photo_too_large: "사진을 더 작게 저장한 후 다시 선택해 주세요.",
    photo_dimensions: "사진의 크기를 줄인 뒤 다시 선택해 주세요.",
    invalid_photo: "사진을 읽을 수 없습니다. JPG 또는 PNG 사진을 선택해 주세요.",
    media_quota_exceeded: "사진 사용 한도에 도달했습니다. 잠시 후 다시 시도하거나 운영자에게 문의해 주세요.",
    media_unavailable: "사진 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    service_unavailable: "서버가 잠시 응답하지 않습니다. 입력 내용은 유지됩니다.",
    rate_limited: "요청이 많습니다. 1분 후 다시 시도해 주세요.",
    unsaved_changes: "저장 중 추가한 내용이 있습니다. 변경 내용을 저장한 뒤 다시 요청해 주세요.",
    publication_unchanged: "기존 내용과 같습니다. 심사가 필요한 내용을 수정한 뒤 다시 요청해 주세요.",
    storage_corrupt: "기기 저장 데이터를 읽지 못했습니다. 데이터를 지우지 말고 앱을 다시 열어 주세요.",
    provider_not_configured:
      "로그인 서비스 설정이 필요합니다. 운영자에게 문의해 주세요.",
    session_changed: "다른 창에서 계정이 변경되었습니다. 다시 로그인해 주세요.",
    challenge_expired: "로그인 대기 시간이 지났습니다. Google 버튼을 다시 눌러 주세요.",
    challenge_used: "Google 버튼을 다시 눌러 로그인해 주세요.",
    session_expired: "로그인이 만료되었습니다. 다시 로그인해 주세요.",
    unauthorized: "로그인이 필요합니다.",
    revision_conflict:
      "다른 기기에서 변경되었습니다. 새로고침 후 다시 확인해 주세요.",
    payments_not_configured:
      "홍보 결제는 준비 중입니다. 아직 결제되지 않았습니다.",
    publication_incomplete:
      "간판 전체 문구, 사진 이용 권한, 세 언어의 판매 품목과 소개를 모두 확인해 주세요.",
    shop_not_approved: "가게 심사가 완료되면 홍보를 신청할 수 있습니다.",
    reauthentication_required: "보안을 위해 다시 로그인한 후 탈퇴해 주세요.",
    terms_changed: "약관이 업데이트되었습니다. 최신 내용을 확인해 주세요.",
    network: "서버에 연결할 수 없습니다. 입력 내용은 유지됩니다.",
    invalid_input: "입력 내용을 확인해 주세요.",
    csrf_rejected: "세션을 새로고침한 뒤 다시 시도해 주세요.",
    forbidden: "이 작업에 대한 권한이 없습니다.",
  };
  const en: Record<string, string> = {
    photo_too_large: "Save a smaller copy of your photo and try again.",
    photo_dimensions: "Resize your photo and try again.",
    invalid_photo: "We couldn’t read this photo. Choose a JPG or PNG image.",
    media_quota_exceeded: "The photo limit has been reached. Try again later or contact support.",
    media_unavailable: "Photos are temporarily unavailable. Please try again shortly.",
    service_unavailable: "The server is temporarily unavailable. Your changes are still here.",
    rate_limited: "Too many requests. Please try again in a minute.",
    storage_corrupt: "Your saved data could not be read. Keep the app data and try reopening the app.",
    provider_not_configured:
      "Sign-in is not configured yet. Please contact support.",
    session_changed: "Your account changed in another window. Please sign in again.",
    session_expired: "Your session expired. Please sign in again.",
    reauthentication_required:
      "Please sign in again before deleting your account.",
    network: "Unable to connect. Your changes are still here.",
    revision_conflict:
      "Your data changed on another device. Refresh before trying again.",
  };
  const ja: Record<string, string> = {
    photo_too_large: "写真のサイズを小さくして、もう一度選択してください。",
    photo_dimensions: "写真のサイズを小さくして、もう一度お試しください。",
    invalid_photo: "写真を読み込めませんでした。JPGまたはPNG形式の写真を選択してください。",
    media_quota_exceeded: "写真の利用上限に達しました。時間をおいて再試行するか、サポートにお問い合わせください。",
    media_unavailable: "写真を読み込めません。少し時間をおいて、もう一度お試しください。",
    service_unavailable: "サーバーに一時的に接続できません。入力内容は保持されています。",
    rate_limited: "リクエストが集中しています。1分後にもう一度お試しください。",
    storage_corrupt: "保存データを読み込めませんでした。データを削除せず、アプリを開き直してください。",
    provider_not_configured:
      "ログインの設定がまだ完了していません。サポートにお問い合わせください。",
    session_changed: "別の画面でアカウントが切り替わりました。もう一度ログインしてください。",
    session_expired:
      "ログインの有効期限が切れました。もう一度ログインしてください。",
    reauthentication_required: "退会する前に、もう一度ログインしてください。",
    network: "サーバーに接続できません。入力内容は保持されています。",
    revision_conflict:
      "別の端末で変更されました。更新してからもう一度お試しください。",
  };
  return lang === "ko"
    ? ko[code] ||
        "처리하지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요."
    : lang === "ja"
      ? ja[code] ||
        "処理できませんでした。入力内容を確認して、もう一度お試しください。"
      : en[code] ||
        "We couldn’t complete that. Check your details and try again.";
};
