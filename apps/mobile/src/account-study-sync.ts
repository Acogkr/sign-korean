import { normalizeStudy, applyOperation } from "../../../packages/domain/study-state.ts";
import type { AccountStudy, StudyOperation } from "../../../packages/domain/study-state.ts";
import type { Study } from "../../../packages/domain/index.ts";
type Snapshot = {state: Study; revision: number};
type IO = {
 active?: () => boolean;
 read: () => Snapshot;
 upload: (pending: StudyOperation[], legacy?: Study) => Promise<{state: Study; revision: number; acknowledged: string[]}>;
 apply: (snapshot: Snapshot) => void;
 cache: (snapshot: Snapshot) => Promise<void>;
};
// Server owns the account projection; the device owns its unfinished session/outbox.
export function createAccountStudySync(io: IO) {
 let queue: Promise<unknown> = Promise.resolve();
 return () => {
  const task=queue.catch(()=>{}).then(async()=>{
   for (let pass=0;pass<20;pass++) {
    if (io.active && !io.active()) return;
    const before=normalizeStudy(io.read().state);
    const result=await io.upload(before.pending.slice(0,200),before.accountSynced?undefined:before.legacy);
    if (io.active && !io.active()) return;
    const latest=normalizeStudy(io.read().state);
    const ack=new Set(result.acknowledged);
    const remaining=latest.pending.filter(o=>!ack.has(o.id));
    let merged: Study=normalizeStudy(result.state);
    for(const op of remaining) merged=applyOperation(merged,op);
    const state: AccountStudy={...merged,session:latest.session,schemaVersion:2,pending:remaining,accountSynced:true,legacy:undefined};
    const snapshot={state:JSON.stringify(state)===JSON.stringify(latest)?io.read().state:state,revision:result.revision};
    io.apply(snapshot);await io.cache(snapshot);
    if (!normalizeStudy(io.read().state).pending.length) return;
   }
   throw Error("study_changed_during_sync");
  });queue=task;return task;
 };
}
