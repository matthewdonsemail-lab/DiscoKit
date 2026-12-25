// The web version's server, in the page (DISCOKIT_WEB=1, on Cloudflare Pages). Signed in with
// log, the app's /api calls are answered from the player's own browser (their threads, cabinet,
// levels and settings, in localStorage) and turns are played by lib/web/engine.ts, reading their
// messages through log and writing with their own SubQ key. Not signed in, the demo answers.
// Cloudflare's Functions (functions/api/...) only do the sign-in and relay to log and SubQ.
import type { LedgerEntry } from '../../../../engine/prompt/ledger.ts';
import type { Settled } from '../../../../engine/prompt/settled.ts';
import { ALL_SLOTS, begin, buySlot, learn, levelOn, progressOf, slotsOf, type Sheet } from '../../../../engine/game/sheet.ts';
import { contextInfo } from '../../../../engine/prompt/compact.ts';
import { journalOf, taskOf } from '../../../../engine/game/journal.ts';
import { conditionAfter, skillRecord } from '../../../../engine/game/outcomes.ts';
import type { Attribute, Check, SkillCards, Turn as GameTurn } from '../../../../engine/types/index.ts';
import { demoAnswer } from '../demo/api';

type Turn = Record<string, unknown> & { who: string; text: string };
type Option = { text: string; skill?: string; id?: string; cls?: string };
type ThreadRec = { id: number; startedAt: string; turns: Turn[]; options: Option[]; ledger?: LedgerEntry[]; settled?: Settled; summary?: string | null; summaryUpTo?: number };
type CabinetRow = { thoughtId: string; state: string; gainedAt: string; turnsLeft: number; doneAt: string | null };
type Player = { name?: string; handles?: string[]; aliases?: string[] };

const K = { threads: 'dkWebThreads', cabinet: 'dkWebCabinet', levels: 'dkWebLevels', weights: 'dkWebWeights', tasks: 'dkWebTasksDone', player: 'dkWebPlayer', key: 'dkWebSubqKey' };
const load = <T,>(k: string, fallback: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? fallback; } catch { return fallback; } };
const save = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const now = () => new Date().toISOString();

// ---- the player's threads ----
type Threads = { current: number; list: ThreadRec[] };
function threads(): Threads {
  const t = load<Threads>(K.threads, { current: 1, list: [] });
  if (!t.list.length) t.list.push({ id: 1, startedAt: now(), turns: [], options: [] });
  if (!t.list.some((x) => x.id === t.current)) t.current = t.list[0].id;
  return t;
}
const current = (t = threads()) => t.list.find((x) => x.id === t.current)!;
function updateCurrent(f: (th: ThreadRec) => void) {
  const t = threads();
  f(current(t));
  save(K.threads, t);
}

// ---- the game's data, for stats and the cabinet ----
type Skill = { id: string; name: string; attribute: string };
type Thought = { id: string; name: string; problem: string; solution?: string; effects: { when: string; bonus?: string; label?: string }[]; lines?: unknown[] };
let skillsP: Promise<Skill[]> | null = null;
let thoughtsP: Promise<Thought[]> | null = null;
const skills = (f: typeof fetch) => (skillsP ??= f('/assets/skills/index.json').then((r) => r.json() as Promise<Skill[]>));
const thoughts = (f: typeof fetch) => (thoughtsP ??= f('/assets/data/thoughts.json').then((r) => r.json() as Promise<Thought[]>));
const CLS: Record<string, string> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };
// The player's sheet (engine/game/sheet.ts), saved under the key that used to hold levels. With
// no messages read up front there's nothing to suggest: three of each until they set it.
const blank = (): Sheet => ({ begun: false, attributes: { Intellect: 3, Psyche: 3, Physique: 3, Motorics: 3 }, signature: 'logic', learned: {}, slots: 0, forgotten: 0 });
const sheet = (): Sheet => { const s = load<Partial<Sheet>>(K.levels, {}); return s.attributes ? (s as Sheet) : blank(); };
const levelsOf = (list: Skill[]): Record<string, number> => { const s = sheet(); return Object.fromEntries(list.map((k) => [k.id, levelOn(s, placed(k))])); };
const placed = (s: Skill) => s as { id: string; attribute: Attribute };
// Every line in every thread; every check rolled, oldest first; and what they leave of you.
const allTurns = () => threads().list.flatMap((th) => th.turns) as unknown as GameTurn[];
const rolls = () => allTurns().flatMap((t) => (t.who === 'You' && t.check && typeof t.check === 'object' ? [t.check as Check] : []));
const condition = (lv: Record<string, number>) => conditionAfter(rolls(), lv.endurance ?? 3, lv.volition ?? 3);
let cardsP: Promise<SkillCards> | null = null;
async function skillInfo(id: string, f: typeof fetch) {
  const card = (await (cardsP ??= f('/assets/data/skillCards.json').then((r) => r.json() as Promise<SkillCards>).catch(() => ({}) as SkillCards)))[id];
  const level = levelsOf(await skills(f))[id] ?? 3;
  return { id, ability: card?.ability ?? '', triggers: (card?.triggers ?? []).slice(0, 3), flaw: card?.flaw ?? '', level: { level, thoughts: [] }, evidence: [], record: skillRecord(allTurns(), id) };
}
const progressNow = () => {
  const said = threads().list.reduce((n, th) => n + th.turns.filter((t) => t.who === 'You').length, 0);
  const held = load<CabinetRow[]>(K.cabinet, []).filter((r) => r.state === 'internalized').length;
  // As the game counts it (engine/game/character.ts): checks you pass, and the skills' own.
  const passed = rolls().filter((c) => c.success).length;
  const passive = allTurns().filter((t) => t.who !== 'You' && t.who !== 'Thought' && typeof t.check === 'string' && t.check.endsWith(': Success')).length;
  return progressOf(sheet(), { said, passed, thought: held, passive });
};
const cabinetList = async (f: typeof fetch) => {
  const all = await thoughts(f);
  return load<CabinetRow[]>(K.cabinet, []).map((r) => { const t = all.find((x) => x.id === r.thoughtId); return { ...r, name: t?.name, problem: t?.problem, solution: t?.solution, effects: t?.effects ?? [] }; });
};

async function stats(f: typeof fetch) {
  const list = await skills(f);
  const lv = levelsOf(list);
  const mine = sheet();
  return {
    at: now(), messages: 0,
    skills: Object.fromEntries(list.map((s) => [s.id, { name: s.name, attribute: s.attribute, level: lv[s.id] ?? 3, z: 0, share: 0, evidence: [] }])),
    attributes: mine.attributes,
    sheet: { ...mine, bonus: {} },
    progress: progressNow(), condition: condition(lv), levels: lv, cabinet: await cabinetList(f),
  };
}

async function cabinetView(f: typeof fetch) {
  const s = await stats(f);
  const rows = load<CabinetRow[]>(K.cabinet, []);
  const all = await thoughts(f);
  return {
    attributes: s.attributes,
    ...s.condition,
    slots: { used: rows.filter((r) => r.state !== 'gained').length, open: slotsOf(sheet()), all: ALL_SLOTS },
    bonuses: [], progress: s.progress,
    total: all.length,
    thoughts: rows.flatMap((r) => {
      const t = all.find((x) => x.id === r.thoughtId);
      if (!t) return [];
      const held = r.state === 'internalized';
      return [{ id: t.id, name: t.name, problem: t.problem, solution: held ? t.solution : undefined, effects: held ? t.effects : t.effects.filter((e) => e.when === 'research'), state: r.state, gainedAt: r.gainedAt, turnsLeft: r.turnsLeft, percent: held ? 100 : r.state === 'gained' ? 0 : Math.round(((4 - r.turnsLeft) / 4) * 100), lines: (t.lines ?? []).length, pairs: 0, strength: 0, situations: [], evidence: [] }];
    }),
  };
}

// ---- settings: the player's own SubQ key and who they are ----
const ENV = [
  { key: 'SUBQ_API_KEY', label: 'Your SubQ API key', note: 'SubQ Savant writes every turn, on your key. It stays in this browser and only goes to SubQ with each turn.', secret: true },
  { key: 'LIFE_PLAYER_NAME', label: 'Your name', note: 'What the skills call you, and how log finds your own messages.', secret: false, restart: true },
  { key: 'LIFE_OWNER_HANDLES', label: 'Your handles', note: 'Comma-separated: your own accounts in log.', secret: false, restart: true },
];
const envValues = () => {
  const p = load<Player>(K.player, {});
  const key = localStorage.getItem(K.key) ?? '';
  return [
    { key: 'SUBQ_API_KEY', set: !!key, value: null },
    { key: 'LIFE_PLAYER_NAME', set: !!p.name, value: p.name ?? '' },
    { key: 'LIFE_OWNER_HANDLES', set: !!p.handles?.length, value: (p.handles ?? []).join(', ') },
  ];
};
function saveEnv(changes: Record<string, string>) {
  const p = load<Player>(K.player, {});
  if ('SUBQ_API_KEY' in changes) {
    if (changes.SUBQ_API_KEY) localStorage.setItem(K.key, changes.SUBQ_API_KEY.trim());
    else localStorage.removeItem(K.key);
  }
  if ('LIFE_PLAYER_NAME' in changes) p.name = changes.LIFE_PLAYER_NAME.trim();
  if ('LIFE_OWNER_HANDLES' in changes) p.handles = changes.LIFE_OWNER_HANDLES.split(',').map((h) => h.trim()).filter(Boolean);
  save(K.player, p);
}
export const webSetup = () => ({ hasKey: !!localStorage.getItem(K.key), name: load<Player>(K.player, {}).name ?? '' });
export function webSaveSetup(key: string, name: string) {
  saveEnv({ ...(key ? { SUBQ_API_KEY: key } : {}), ...(name ? { LIFE_PLAYER_NAME: name } : {}) });
}

// ---- a turn, played here ----
const folding = new Set<number>();
function turnStream(body: { say?: string; option?: Option; opening?: boolean }, f: typeof fetch): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      const send = (e: unknown) => c.enqueue(encoder.encode(JSON.stringify(e) + '\n'));
      try {
        // The engine carries the player's name in its prompts: set it before it loads.
        (globalThis as { __discokitPlayer?: Player }).__discokitPlayer = load<Player>(K.player, {});
        const { runWebTurn, foldThread } = await import('./engine');
        const th = current();
        const before = progressNow();
        const cab = load<CabinetRow[]>(K.cabinet, []);
        // The cabinet ticks over: each internalizing thought is a turn closer.
        const done: string[] = [];
        if (!body.opening) for (const r of cab) if (r.state === 'internalizing' && --r.turnsLeft <= 0) { r.state = 'internalized'; r.turnsLeft = 0; r.doneAt = now(); done.push(r.thoughtId); }
        const out = await runWebTurn({ say: body.say, opening: body.opening, option: (body.option ?? null) as never, thread: th.turns as never, summary: th.summary, summaryUpTo: th.summaryUpTo, levels: levelsOf(await skills(f)), rolls: rolls(), weights: load<{ skills?: Record<string, number> }>(K.weights, {}).skills ?? {}, cabinet: cab, subqKey: localStorage.getItem(K.key) ?? '', offered: th.options as never, ledger: th.ledger ?? [], settled: th.settled ?? null }, send);
        const all = await thoughts(fetch);
        updateCurrent((t) => {
          if (out.you) t.turns.push(out.you as unknown as Turn);
          t.turns.push(...(out.voices as unknown as Turn[]));
          t.options = out.options as Option[];
          t.ledger = out.ledger;
          t.settled = out.settled;
          for (const id of done) { const x = all.find((y) => y.id === id); if (x) { t.turns.push({ who: 'Thought', id: `thought:${id}`, cls: 'thought', check: 'Internalized', text: `${x.name} — ${x.solution ?? ''}` }); send({ type: 'thought', stage: 'internalized', thought: { id, name: x.name, text: x.solution, effects: x.effects.filter((e) => e.when === 'completion').map((e) => e.bonus) } }); } }
          if (out.thought && !cab.some((r) => r.thoughtId === out.thought!.id)) {
            cab.push({ thoughtId: out.thought.id, state: 'gained', gainedAt: now(), turnsLeft: 4, doneAt: null });
            t.turns.push({ who: 'Thought', id: `thought:${out.thought.id}`, cls: 'thought', check: 'Gained', text: `${out.thought.name} — ${out.thought.problem}` });
            send({ type: 'thought', stage: 'gained', thought: { id: out.thought.id, name: out.thought.name, text: out.thought.problem, effects: [] } });
          }
        });
        save(K.cabinet, cab);
        // The older lines are folded away while you read; if that fails, the next turn tries again.
        const played = threads().list.find((x) => x.id === th.id);
        if (played && !folding.has(th.id)) {
          folding.add(th.id);
          foldThread(localStorage.getItem(K.key) ?? '', played.turns as never, played.summary ?? null, played.summaryUpTo ?? -1)
            .then((r) => { if (!r) return; const t = threads(); const x = t.list.find((y) => y.id === th.id); if (x) { Object.assign(x, r); save(K.threads, t); } })
            .catch((e) => console.error('[life] compaction failed:', e))
            .finally(() => folding.delete(th.id));
        }
        const task = taskOf((out.you as unknown as GameTurn | null)?.plan);
        if (task) send({ type: 'task', title: task.title });
        const after = progressNow();
        if (after.xp > before.xp) send({ type: 'gain', gain: { xp: after.xp - before.xp, up: after.earned - before.earned } });
      } catch (e) {
        send({ type: 'error', error: (e as Error).message });
      }
      c.close();
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } });
}

// ---- routing ----
let signedIn: boolean | null = null;
async function isSignedIn(real: typeof fetch): Promise<boolean> {
  if (signedIn !== null) return signedIn;
  const s = (await real('/api/log/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ signedIn: false }))) as { signedIn?: boolean };
  return (signedIn = !!s.signedIn);
}

// Straight to Cloudflare's Functions: the sign-in and the relays.
const RELAYS = ['/api/log/status', '/api/log/signout', '/api/log/call', '/api/subq'];

async function answer(route: string, method: string, body: string | null, f: typeof fetch, search = ''): Promise<Response> {
  const parsed = body ? (JSON.parse(body) as Record<string, unknown>) : {};
  if (route === '/api/session') { const th = current(); return json({ id: th.id, startedAt: th.startedAt, turns: th.turns, options: th.options, cabinet: await cabinetList(f), summary: null, summaryUpTo: -1 }); }
  if (route === '/api/turn') return method === 'POST' ? turnStream(parsed, f) : json(null);
  if (route === '/api/journal') {
    const done = load<Record<string, string | { doneAt: string; status: string }>>(K.tasks, {});
    const { key, state, done: is } = (method === 'POST' ? parsed : {}) as { key?: string; state?: string; done?: boolean };
    if (key) {
      const to = typeof state === 'string' ? state : is ? 'done' : 'open';
      if (to === 'open') delete done[key];
      else done[key] = { doneAt: now(), status: to };
      save(K.tasks, done);
    }
    const t = threads();
    return json(journalOf(t.list.map((x) => ({ id: x.id, open: x.id === t.current, turns: x.turns as unknown as GameTurn[], options: x.options as never, settled: x.settled ?? null })), done));
  }
  if (route === '/api/stats') return json(await stats(f));
  if (route === '/api/skill') return json(await skillInfo(new URLSearchParams(search).get('id') ?? '', f));
  if (route === '/api/cabinet') return json(await cabinetView(f));
  if (route === '/api/cabinet/research') {
    const cab = load<CabinetRow[]>(K.cabinet, []);
    const id = String(parsed.id ?? '');
    const row = cab.find((r) => r.thoughtId === id);
    if (!row) return json({ ok: false, error: "This thought hasn't come to you yet" });
    if (row.state !== 'gained') return json({ ok: false, error: 'Already in a slot' });
    if (cab.filter((r) => r.state !== 'gained').length >= slotsOf(sheet())) return json({ ok: false, error: 'No free slot: open one or forget a thought first' });
    Object.assign(row, { state: 'internalizing', turnsLeft: 4 });
    save(K.cabinet, cab);
    return json({ ok: true });
  }
  if (route === '/api/cabinet/forget') { save(K.cabinet, load<CabinetRow[]>(K.cabinet, []).filter((r) => r.thoughtId !== String(parsed.id ?? ''))); return json({ ok: true, progress: progressNow() }); }
  if (route === '/api/context') return json(contextInfo(current().turns as unknown as GameTurn[], current().summary ?? null, current().summaryUpTo ?? -1, 0, null));
  if (route === '/api/people') return json([]);
  if (route === '/api/weights') {
    if (method === 'POST') { save(K.weights, parsed); return json({ ok: true, ...parsed }); }
    const [list, all] = await Promise.all([skills(f), thoughts(f)]);
    const w = load<{ skills?: Record<string, number>; thoughts?: Record<string, number> }>(K.weights, {});
    return json({ skills: list.map((s) => ({ id: s.id, name: s.name, cls: CLS[s.attribute], weight: w.skills?.[s.id] ?? 1 })), thoughts: all.map((t) => ({ id: t.id, name: t.name, found: true, weight: w.thoughts?.[t.id] ?? 1 })) });
  }
  if (route === '/api/threads') {
    const t = threads();
    if (method === 'POST') { const id = Math.max(...t.list.map((x) => x.id)) + 1; t.list.push({ id, startedAt: now(), turns: [], options: [] }); t.current = id; save(K.threads, t); return json({ ok: true, id }); }
    return json([...t.list].reverse().map((x) => ({ id: x.id, startedAt: x.startedAt, lastAt: String(x.turns.at(-1)?.at ?? x.startedAt), lines: x.turns.length, title: String(x.turns.find((u) => u.who === 'You')?.text ?? x.turns[0]?.text ?? 'A new thread'), last: String(x.turns.at(-1)?.text ?? ''), open: x.id === t.current })));
  }
  if (route === '/api/threads/open') { const t = threads(); const id = Number(parsed.id); if (!t.list.some((x) => x.id === id)) return json({ ok: false, error: 'No such thread' }); t.current = id; save(K.threads, t); return json({ ok: true, id }); }
  if (route === '/api/session/new') { const t = threads(); const id = Math.max(...t.list.map((x) => x.id)) + 1; t.list.push({ id, startedAt: now(), turns: [], options: [] }); t.current = id; save(K.threads, t); return json({ ok: true }); }
  if (route === '/api/character') {
    const list = (await skills(f)).map(placed);
    const b = parsed as { begin?: Pick<Sheet, 'attributes' | 'signature'>; learn?: Record<string, number>; slot?: boolean };
    const next = b.begin ? begin(sheet(), b.begin.attributes, b.begin.signature, list) : b.learn ? learn(sheet(), b.learn, progressNow().available, list) : b.slot ? buySlot(sheet(), progressNow().available) : 'Nothing to save';
    if (typeof next !== 'string') save(K.levels, next);
    return json({ ok: typeof next !== 'string', ...(typeof next === 'string' ? { error: next } : {}), progress: progressNow() });
  }
  if (route === '/api/env') {
    if (method === 'POST') { saveEnv((parsed.changes ?? {}) as Record<string, string>); }
    return json({ settings: ENV, values: envValues() });
  }
  return json({ error: 'Not in the web version' }, 404);
}

export function installWebApi(): void {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const { pathname, search, origin } = new URL(url, location.href);
    if (origin !== location.origin || !pathname.startsWith('/api/')) return real(input, init);
    if (RELAYS.includes(pathname)) {
      if (pathname === '/api/log/signout') signedIn = null;
      return real(input, init);
    }
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (!(await isSignedIn(real))) return demoAnswer(pathname + search, method, real);
    return answer(pathname, method, typeof init?.body === 'string' ? init.body : null, real, search);
  };
}
