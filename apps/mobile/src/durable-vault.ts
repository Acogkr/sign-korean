type Envelope<T> = { generation: number; value: T };
type IO = {
 read: (slot: string) => Promise<string | null>;
 write: (slot: string, data: string) => Promise<void>;
 remove: (slot: string) => Promise<void>;
 encode: (value: unknown) => Promise<string>;
 decode: (data: string) => Promise<unknown>;
};
export class CorruptVault extends Error { constructor() { super("storage_corrupt"); } }
// Alternate authenticated generations: interruption never overwrites the last valid copy.
export function createDurableVault(io: IO) {
 let queue: Promise<unknown> = Promise.resolve();
 const serialize = <T>(work: () => Promise<T>) => {
  const task = queue.catch(() => {}).then(work); queue = task; return task;
 };
 const slots = (name: string) => [name, name + ".0", name + ".1"];
 async function latest<T>(name: string) {
  let exists = false;
  const valid: { slot: string; generation: number; value: T }[] = [];
  for (const slot of slots(name)) {
   try {
    const raw = await io.read(slot); if (raw === null) continue; exists = true;
    const value = await io.decode(raw);
    if (slot === name) valid.push({slot, generation: 0, value: value as T});
    else {
     const e = value as Envelope<T>;
     if (!Number.isSafeInteger(e.generation) || e.generation < 1 || !("value" in e)) throw new CorruptVault();
     valid.push({slot, ...e});
    }
   } catch { exists = true; /* A readable valid generation can recover I/O or authentication failure. */ }
  }
  if (exists && !valid.length) throw new CorruptVault();
  return valid.sort((a,b) => b.generation - a.generation)[0];
 }
 return {
  read: <T>(name: string, fallback: T): Promise<T> => serialize(async () => (await latest<T>(name))?.value ?? fallback),
  write: (name: string, value: unknown) => serialize(async () => {
   const previous = await latest(name);
   const slot = previous?.slot === name + ".0" ? name + ".1" : name + ".0";
   const next = {generation: (previous?.generation ?? 0) + 1, value};
   await io.write(slot, await io.encode(next));
   const verified = await io.decode((await io.read(slot))!);
   if (JSON.stringify(verified) !== JSON.stringify(next)) throw new CorruptVault();
   // Legacy copy is removed only after a durable generation was verified.
   if (previous?.slot === name) await io.remove(name);
  }),
  erase: (name: string) => serialize(async () => { for (const slot of slots(name)) await io.remove(slot); }),
 };
}
