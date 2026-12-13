import { emptyStudy } from "../../../packages/domain/index.ts";
import type { Study } from "../../../packages/domain/index.ts";

type Snapshot = { state: Study; revision: number };
type SyncIO = {
  read: () => Snapshot;
  remote: () => Promise<Snapshot>;
  put: (snapshot: Snapshot) => Promise<{ revision: number }>;
  apply: (snapshot: Snapshot) => void;
  cache: (snapshot: Snapshot) => Promise<void>;
};
export class StudyConflict extends Error {}
export function pristineStudy(state: Study) {
  const empty = emptyStudy();
  return Object.keys({ ...empty, ...state }).every(key =>
    JSON.stringify(state[key as keyof Study]) === JSON.stringify(empty[key as keyof Study]));
}
// One queue per user/installation; take the snapshot after waiting for the server.
// A write made during PUT is flushed before this promise can authorize logout.
export function createStudySync(io: SyncIO) {
  let queue: Promise<unknown> = Promise.resolve();
  return () => {
    const task = queue.catch(() => {}).then(async () => {
      const remote = await io.remote();
      let snapshot = io.read();
      if (remote.revision !== snapshot.revision) {
        if (snapshot.revision !== 0 || !pristineStudy(snapshot.state)) throw new StudyConflict();
        io.apply(remote);
        await io.cache(remote);
        if (JSON.stringify(io.read().state) === JSON.stringify(remote.state)) return;
      }
      // Usually one pass. Changes while the network was in flight need another pass.
      for (let pass = 0; pass < 10; pass++) {
        snapshot = io.read();
        const result = await io.put(snapshot);
        const latest = { state: io.read().state, revision: result.revision };
        io.apply(latest);
        await io.cache(latest);
        if (JSON.stringify(io.read().state) === JSON.stringify(snapshot.state)) return;
      }
      throw new Error("study_changed_during_sync");
    });
    queue = task;
    return task;
  };
}
