type Pair<U> = { accessToken: string; refreshToken: string; user: U };
type IO<U> = {
  get: () => Promise<string | null>;
  set: (token: string) => Promise<void>;
  clear: () => Promise<void>;
  cache: (user: U | null) => Promise<void>;
};
export class SessionEnded extends Error {}
// Serialize secure persistence, and prevent a late refresh from reviving a logout.
export function createSessionVault<U>(io: IO<U>) {
  let access = "", epoch = 0;
  let writes: Promise<unknown> = Promise.resolve();
  let refreshing: Promise<U> | null = null;
  const persist = (pair: Pair<U>, expected: number) => {
    const task = writes.catch(() => {}).then(async () => {
      if (expected !== epoch) throw new SessionEnded();
      try {
        await io.set(pair.refreshToken);
        if (expected !== epoch) throw new SessionEnded();
        await io.cache(pair.user);
        if (expected !== epoch) throw new SessionEnded();
        access = pair.accessToken;
        return pair.user;
      } catch (e) {
        access = "";
        await io.clear();
        await io.cache(null);
        throw e;
      }
    });
    writes = task;
    return task;
  };
  return {
    access: () => access,
    generation: () => epoch,
    accept: (pair: Pair<U>) => { access = ""; refreshing = null; return persist(pair, ++epoch); },
    refresh: (load: (token: string) => Promise<Pair<U>>) => {
      if (!refreshing) {
        const expected = epoch;
        const task = (async () => {
          const token = await io.get();
          if (expected !== epoch || !token) throw new SessionEnded();
          try {
            return await persist(await load(token), expected);
          } catch (error) {
            if (expected !== epoch) throw new SessionEnded();
            throw error;
          }
        })();
        const current = task.finally(() => { if (refreshing === current) refreshing = null; });
        refreshing = current;
      }
      return refreshing;
    },
    clear: () => {
      ++epoch;
      access = "";
      refreshing = null;
      const task = writes.catch(() => {}).then(async () => { await io.clear(); await io.cache(null); });
      writes = task;
      return task;
    },
  };
}
