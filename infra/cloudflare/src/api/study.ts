import { DB, DAY, Problem, boolean, dateKey, identifier, integer, now, object, requireApi, type Row, type Statement } from './core';

const MAX_TIME = 253402300799999;
const fields = ['studied','known','reviewed','assisted','checked','correct'];
const n = (value: unknown): number => typeof value === 'number' ? value : 0;
const item = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const blank = (): Row => ({ progress: {}, daily: {}, checks: {}, saved: [], hidden: [] });
const mutable = (value: Row): Row => ({ ...blank(), ...structuredClone(value) });
function ids(value: unknown): void {
  requireApi(Array.isArray(value) && value.length <= 2000 && new Set(value).size === value.length);
  value.forEach(v => identifier(v));
}
export function validateStudy(value: unknown): asserts value is Row {
  const state = object(value);
  requireApi(Object.keys(state).every(k => ['progress','daily','saved','hidden','session','checks'].includes(k)));
  if ('progress' in state) {
    const progress = object(state.progress); requireApi(Object.keys(progress).length <= 2000);
    for (const [key, value] of Object.entries(progress)) {
      identifier(key); const p = object(value);
      requireApi(Object.keys(p).every(k => ['level','due','seen','firstAt','lastAt'].includes(k)));
      integer(p.level, 6); integer(p.due, MAX_TIME); integer(p.seen, 100000000);
      for (const key of ['firstAt','lastAt']) if (key in p) integer(p[key], MAX_TIME);
    }
  }
  if ('daily' in state) {
    const daily = object(state.daily); requireApi(Object.keys(daily).length <= 10000);
    for (const [key, value] of Object.entries(daily)) {
      dateKey(key); const d = object(value); requireApi(Object.keys(d).every(k => fields.includes(k)));
      for (const key of fields.slice(0, 3)) integer(d[key], 100000000);
      for (const key of fields.slice(3)) if (key in d) integer(d[key], 100000000);
      requireApi(d.known <= d.studied && d.reviewed <= d.studied && n(d.assisted) <= d.studied && n(d.checked) <= d.studied && n(d.correct) <= n(d.checked));
    }
  }
  if ('checks' in state) {
    const checks = object(state.checks); requireApi(Object.keys(checks).length <= 2000);
    for (const [key, value] of Object.entries(checks)) {
      identifier(key); const c = object(value);
      requireApi(Object.keys(c).every(k => ['at','correct','hinted','studyAt','photoKey'].includes(k)));
      integer(c.at, MAX_TIME); integer(c.studyAt, MAX_TIME); requireApi(typeof c.correct === 'boolean' && typeof c.hinted === 'boolean'); identifier(c.photoKey);
    }
  }
  for (const key of ['saved','hidden']) if (key in state) ids(state[key]);
  if (state.session != null) {
    const s = object(state.session); requireApi(Object.keys(s).every(k => ['id','ids','index','hinted','review','topic'].includes(k)));
    ids(s.ids); integer(s.index, s.ids.length); requireApi(typeof s.review === 'boolean');
    if ('hinted' in s) requireApi(typeof s.hinted === 'boolean');
    if ('id' in s) identifier(s.id);
    if ('topic' in s) requireApi(['All','Food','Shopping','Transport','Everyday'].includes(s.topic));
  }
}
function normalizeOperation(value: unknown): Row {
  const op = object(value);
  requireApi(typeof op.id === 'string' && /^[A-Za-z0-9-]{16,80}$/.test(op.id));
  requireApi(['answer','check','saved','hidden'].includes(op.kind));
  requireApi(typeof op.value === 'boolean');
  return { id: op.id, kind: op.kind, target: identifier(op.target), at: integer(op.at, now() + 300000), day: dateKey(op.day), value: op.value, reviewed: boolean(op.reviewed), hinted: boolean(op.hinted), photoKey: op.photoKey === undefined || op.photoKey === '' ? '' : identifier(op.photoKey, 100) };
}
const order = (a: Row, b: Row) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function replay(base: Row, attempts: Row[]): { progress: Row; check: Row | undefined; counts: Row } {
  let p = { ...base }, check: Row | undefined;
  const counts: Row = {};
  for (const op of attempts) {
    if (!['answer','check'].includes(op.kind)) continue;
    if (op.kind === 'check') {
      check = { at: op.at, correct: op.value, hinted: op.hinted, studyAt: n(p.lastAt), photoKey: op.photoKey };
      if (!op.hinted && n(p.lastAt) > 0 && op.at - p.lastAt >= DAY) {
        const c = counts[op.day] ?? { checked: 0, correct: 0 }; c.checked++; if (op.value) c.correct++; counts[op.day] = c;
      }
    }
    const tooSoon = n(p.lastAt) > 0 && op.at - p.lastAt < DAY / 4;
    const level = !op.value ? 0 : op.hinted ? 1 : tooSoon ? Math.max(1, n(p.level)) : Math.min(6, n(p.level) + 1);
    p = { level, due: op.at + (op.value ? [1,1,3,7,14,30,60][level] * DAY : 600000), seen: n(p.seen) + 1, firstAt: n(p.firstAt) || op.at, lastAt: op.at };
  }
  return { progress: p, check, counts };
}
function importLegacy(incoming: Row, old: Row, state: Row, base: Row, operations: Row[]): Row {
  validateStudy(incoming);
  const merged = mutable(old);
  for (const [day, value] of Object.entries(item(incoming.daily))) {
    const before = item(old.daily?.[day]), v = item(value), totals = item(state.daily[day]), baseline = item(base.daily[day]);
    const joined: Row = {}, next: Row = {}, nextBase: Row = {};
    for (const key of fields) { joined[key] = Math.max(n(before[key]), n(v[key])); next[key] = n(totals[key]) + joined[key] - n(before[key]); nextBase[key] = n(baseline[key]) + joined[key] - n(before[key]); }
    merged.daily[day] = joined; state.daily[day] = next; base.daily[day] = nextBase;
  }
  for (const [key, value] of Object.entries(item(incoming.progress))) {
    const before = item(old.progress?.[key]), v = item(value), delta = Math.max(0, n(v.seen) - n(before.seen));
    if (!delta) continue;
    const previous = item(base.progress[key]);
    const selected = !Object.keys(previous).length || Object.keys(before).length || n(v.level) <= n(previous.level) ? v : previous;
    base.progress[key] = { ...selected, seen: n(previous.seen) + delta };
    state.progress[key] = { ...selected, seen: n(state.progress[key]?.seen) + delta }; merged.progress[key] = v;
  }
  for (const key of ['saved','hidden']) {
    const values: string[] = incoming[key] ?? [], previous: string[] = old[key] ?? [];
    state[key] = [...new Set([...state[key], ...values.filter(v => !previous.includes(v) && !operations.some(op => op.kind === key && op.target === v))])];
    base[key] = [...new Set([...base[key], ...values])]; merged[key] = [...new Set([...previous, ...values])];
  }
  return merged;
}
export class Study {
  constructor(public db: DB) {}
  async sync(uid: string, input: Row): Promise<Row> {
    requireApi((await this.db.ready(uid)).role === 'learner', 'learner_required', 403);
    requireApi(typeof input.installationId === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(input.installationId));
    requireApi(input.operations === undefined || Array.isArray(input.operations));
    requireApi((input.operations ?? []).length <= 200);
    const operations: Row[] = (input.operations ?? []).map(normalizeOperation);
    if (input.legacy != null) validateStudy(input.legacy);
    // An optimistic revision guards ALL import, event and projection writes in one batch.
    // Retry from current data on contention, never acknowledge a partially committed upload.
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await this.commit(uid, input.installationId, operations, input.legacy); }
      catch (error) { if (!(error instanceof Problem) || error.code !== 'study_retry' || attempt === 2) throw error instanceof Problem && error.code === 'study_retry' ? new Problem('revision_conflict', 409) : error; }
    }
    throw new Problem('revision_conflict', 409);
  }
  private async commit(uid: string, installation: string, operations: Row[], legacy?: Row): Promise<Row> {
    const row = (await this.db.rows('SELECT * FROM study_account WHERE user_id=?', uid))[0];
    const state = mutable(row ? JSON.parse(row.body) : blank()), base = mutable(row ? JSON.parse(row.baseline) : blank());
    const oldBase = structuredClone(base), revision = row?.revision ?? 0;
    const imports: { installation: string; state: Row }[] = [];
    if (!row) for (const snapshot of await this.db.rows('SELECT installation_id,body FROM study_snapshot WHERE user_id=? ORDER BY updated_at', uid)) imports.push({ installation: snapshot.installation_id, state: JSON.parse(snapshot.body) });
    if (legacy != null) imports.push({ installation, state: legacy });
    const targets = new Set<string>(operations.map(op => op.target));
    for (const entry of imports) { Object.keys(entry.state.progress ?? {}).forEach(k => targets.add(k)); for (const key of ['saved','hidden']) (entry.state[key] ?? []).forEach((k: string) => targets.add(k)); }
    const existing: Row[] = targets.size ? (await this.db.rows('SELECT body FROM study_operation WHERE user_id=? AND target IN (SELECT value FROM json_each(?)) ORDER BY occurred_at,id', uid, JSON.stringify([...targets]))).map(r => JSON.parse(r.body)) : [];
    const byId = new Map(existing.map(op => [op.id, op]));
    // Also look up operation IDs independently of target to reject reused IDs with a different target.
    if (operations.length) for (const r of await this.db.rows('SELECT body FROM study_operation WHERE user_id=? AND id IN (SELECT value FROM json_each(?))', uid, JSON.stringify(operations.map(op => op.id)))) { const op = JSON.parse(r.body); byId.set(op.id, op); }
    const imported = new Map<string, Row>();
    const storedImports = imports.length ? await this.db.rows('SELECT installation_id,body FROM study_import WHERE user_id=?', uid) : [];
    storedImports.forEach(r => imported.set(r.installation_id, JSON.parse(r.body)));
    const writes: Statement[] = [];
    for (const entry of imports) {
      const merged = importLegacy(entry.state, imported.get(entry.installation) ?? blank(), state, base, existing); imported.set(entry.installation, merged);
      writes.push(['INSERT INTO study_import VALUES(?,?,?) ON CONFLICT(user_id,installation_id) DO UPDATE SET body=excluded.body', uid, entry.installation, JSON.stringify(merged)]);
    }
    const added: Row[] = [];
    for (const op of operations) {
      const old = byId.get(op.id);
      if (old) { requireApi(Object.keys(op).every(k => (old[k] ?? (['hinted','reviewed'].includes(k) ? false : '')) === op[k]), 'operation_conflict', 409); continue; }
      if (op.kind === 'check') requireApi(/^[a-zA-Z0-9-]{1,100}$/.test(op.photoKey) && (state.progress[op.target] || [...existing, ...added].some(v => v.target === op.target && ['answer','check'].includes(v.kind))));
      added.push(op); byId.set(op.id, op);
      if (['answer','check'].includes(op.kind)) {
        const d = state.daily[op.day] ?? Object.fromEntries(fields.map(k => [k, 0]));
        d.studied = n(d.studied) + 1; d.known = n(d.known) + Number(op.value); d.reviewed = n(d.reviewed) + Number(op.reviewed); d.assisted = n(d.assisted) + Number(op.hinted); state.daily[op.day] = d;
      }
    }
    const all = [...existing, ...added].sort(order);
    for (const target of targets) {
      const before = replay(item(oldBase.progress[target]), existing.filter(op => op.target === target));
      const afterOps = all.filter(op => op.target === target), after = replay(item(base.progress[target]), afterOps);
      if (afterOps.some(op => ['answer','check'].includes(op.kind))) state.progress[target] = after.progress;
      if (after.check) state.checks[target] = after.check;
      for (const day of new Set([...Object.keys(before.counts), ...Object.keys(after.counts)])) {
        const d = state.daily[day] ?? Object.fromEntries(fields.map(k => [k, 0]));
        for (const field of ['checked','correct']) d[field] = n(d[field]) + n(after.counts[day]?.[field]) - n(before.counts[day]?.[field]);
        state.daily[day] = d;
      }
      for (const kind of ['saved','hidden']) {
        const latest = afterOps.filter(op => op.kind === kind).at(-1);
        if (latest) state[kind] = latest.value ? [...new Set([...state[kind], target])] : state[kind].filter((v: string) => v !== target);
      }
    }
    validateStudy(state);
    const body = JSON.stringify(state), baseline = JSON.stringify(base);
    requireApi(body.length <= 250000 && baseline.length <= 250000, 'study_too_large', 413);
    if (added.length) writes.push(['INSERT INTO study_operation(user_id,id,kind,target,occurred_at,body) SELECT ?,json_extract(value,\'$.id\'),json_extract(value,\'$.kind\'),json_extract(value,\'$.target\'),json_extract(value,\'$.at\'),value FROM json_each(?)', uid, JSON.stringify(added)]);
    writes.push(['INSERT INTO study_account VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET body=excluded.body,baseline=excluded.baseline,revision=excluded.revision', uid, body, baseline, revision + 1]);
    await this.db.atomic('SELECT COALESCE((SELECT revision FROM study_account WHERE user_id=?),0)=? AND EXISTS(SELECT 1 FROM app_user WHERE id=? AND role=\'learner\')', [uid, revision, uid], writes, 'study_retry');
    return { state: { ...state, schemaVersion: 2, accountSynced: true, pending: [] }, revision: revision + 1, acknowledged: operations.map(op => op.id) };
  }
}
