import { emptyStudy, answer, dayKey } from "./index.ts";
import type { Study } from "./index.ts";
import { nextProgress } from "./learning-growth.ts";
export type StudyOperation = { id: string; kind: "answer" | "check" | "saved" | "hidden"; target: string; at: number; day: string; value: boolean; reviewed?: boolean; hinted?: boolean; photoKey?: string };
export type AccountStudy = Study & { schemaVersion: 2; pending: StudyOperation[]; accountSynced: boolean; legacy?: Study };
const object = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown, max = 100000000): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;
export function normalizeStudy(raw: unknown): AccountStudy {
 if (!object(raw)) throw Error("invalid_study");
 const s = { ...emptyStudy(), ...raw } as Study;
 if (!object(s.progress) || !object(s.daily) || ![s.saved,s.hidden].every(a=>Array.isArray(a)&&a.every(id=>typeof id==="string"))) throw Error("invalid_study");
 for (const p of Object.values(s.progress)) if (!object(p) || !count(p.level,6) || !count(p.due,253402300799999) || !count(p.seen)||(p.firstAt!==undefined&&!count(p.firstAt,253402300799999))||(p.lastAt!==undefined&&!count(p.lastAt,253402300799999))) throw Error("invalid_study");
 for (const [day,d] of Object.entries(s.daily)) if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !object(d) || !count(d.studied) || !count(d.known) || !count(d.reviewed) || d.known>d.studied || d.reviewed>d.studied) throw Error("invalid_study");
 if (s.session && (!Array.isArray(s.session.ids)||s.session.ids.some(id=>typeof id!=="string")||!count(s.session.index,s.session.ids.length)||typeof s.session.review!=="boolean")) throw Error("invalid_study");
 if (s.session?.practice!==undefined && typeof s.session.practice!=="boolean") throw Error("invalid_study");
 if (s.session?.results!==undefined && (!Array.isArray(s.session.results)||s.session.results.length>s.session.index||s.session.results.some(r=>!object(r)||typeof r.id!=="string"||!s.session!.ids.includes(r.id)||typeof r.known!=="boolean"||typeof r.wasKnown!=="boolean"))) throw Error("invalid_study");
 for (const d of Object.values(s.daily)) for(const key of ["assisted","checked","correct"] as const) if(d[key]!==undefined&&(!count(d[key])||d[key]!>d.studied)) throw Error("invalid_study");
 for(const d of Object.values(s.daily))if((d.correct||0)>(d.checked||0))throw Error("invalid_study");
 const session=s.session;
 if(session){
  for(const key of ["check","hinted","listened"] as const)if(session[key]!==undefined&&typeof session[key]!=="boolean")throw Error("invalid_study");
  const q=session.question;
  if(session.check&&session.index<session.ids.length){
   if(!q||typeof q.key!=="string"||!Array.isArray(q.options)||q.options.length!==3||!count(q.correct,2)||q.options.some(o=>!object(o)||!(["en","ja","ko"] as const).every(l=>typeof o[l]==="string"&&o[l].length>0&&o[l].length<=200)))throw Error("invalid_study");
   if(session.feedback&&(!count(session.feedback.choice,2)||session.feedback.correct!==(session.feedback.choice===q.correct)))throw Error("invalid_study");
  }
 }
 const pending = raw.pending ?? [];
 if (!Array.isArray(pending) || pending.some(o=>!object(o)||typeof o.id!=="string"||typeof o.target!=="string"||!["answer","check","saved","hidden"].includes(o.kind)||typeof o.value!=="boolean"||!count(o.at,253402300799999)||typeof o.day!=="string"||(o.hinted!==undefined&&typeof o.hinted!=="boolean"))) throw Error("invalid_study");
 if (s.checks && (!object(s.checks)||Object.values(s.checks).some(c=>!object(c)||!count(c.at,253402300799999)||!count(c.studyAt,253402300799999)||typeof c.correct!=="boolean"||typeof c.hinted!=="boolean"||typeof c.photoKey!=="string"))) throw Error("invalid_study");
 const legacy = raw.accountSynced ? undefined : raw.legacy ?? {progress:s.progress,daily:s.daily,saved:s.saved,hidden:s.hidden};
 return {progress:s.progress,daily:s.daily,saved:s.saved,hidden:s.hidden,checks:s.checks||{},session:s.session,schemaVersion:2,pending,accountSynced:raw.accountSynced===true,...(legacy?{legacy}: {})};
}
export function applyOperation(state: Study, op: StudyOperation): Study {
 if (op.kind === "saved" || op.kind === "hidden") {
  const field = op.kind;
  return {...state,[field]:op.value ? [...new Set([...state[field],op.target])] : state[field].filter(id=>id!==op.target)};
 }
 const next = {...state,progress:{...state.progress},daily:{...state.daily}};
 const p=next.progress[op.target];
 const delayed=op.kind==="check"&&!op.hinted&&!!p?.lastAt&&op.at-p.lastAt>=86400000;
 next.progress[op.target]=nextProgress(p,op.at,op.value,!!op.hinted);
 const d=next.daily[op.day]??{studied:0,known:0,reviewed:0};
 next.daily[op.day]={...d,studied:d.studied+1,known:d.known+Number(op.value),reviewed:d.reviewed+Number(!!op.reviewed),assisted:(d.assisted||0)+Number(!!op.hinted),checked:(d.checked||0)+Number(delayed),correct:(d.correct||0)+Number(delayed&&op.value)};
 if(op.kind==="check")next.checks={...state.checks,[op.target]:{at:op.at,correct:op.value,hinted:!!op.hinted,studyAt:p?.lastAt||0,photoKey:op.photoKey||""}};
 return next;
}
export function recordAnswer(state: Study, target: string, known: boolean, id: string): AccountStudy {
 const s=normalizeStudy(state);const at=Date.now();const next=answer(s,target,known,at);
 const op: StudyOperation={id,kind:"answer",target,at,day:dayKey(new Date(at)),value:known,reviewed:!!s.progress[target],hinted:!!(s.session?.hinted||s.session?.listened)};
 return {...next,schemaVersion:2,pending:[...s.pending,op],accountSynced:s.accountSynced,legacy:s.legacy};
}
export function recordCheck(state: Study, target: string, correct: boolean, id: string, photoKey: string): AccountStudy {
 const s=normalizeStudy(state);
 const op:StudyOperation={id,kind:"check",target,value:correct,at:Date.now(),day:dayKey(),reviewed:!!s.progress[target],hinted:!!(s.session?.hinted||s.session?.listened),photoKey};
 return {...s,...applyOperation(s,op),pending:[...s.pending,op]};
}
export function recordPreference(state: Study, target: string, kind: "saved"|"hidden", value: boolean, id: string): AccountStudy {
 const s=normalizeStudy(state);const op: StudyOperation={id,kind,target,value,at:Date.now(),day:dayKey()};
 return {...s,...applyOperation(s,op),pending:[...s.pending,op]};
}
