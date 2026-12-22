// The demo's server, in the page: every /api call the app makes is answered here with a
// made-up player's life (scripts/demo.ts), so discokit.pages.dev plays with no server, no
// keys and no log. Turns are scripted (demo/turns.ts) and stream in like real ones.
import { LINES, OPTIONS } from '../../../../scripts/demo.ts';
import { levelOn, type Sheet } from '../../../../engine/game/sheet.ts';
import { contextInfo } from '../../../../engine/prompt/compact.ts';
import { journalOf } from '../../../../engine/game/journal.ts';
import { skillRecord } from '../../../../engine/game/outcomes.ts';
import type { Attribute, SkillCards, Turn } from '../../../../engine/types/index.ts';
import { DEMO_TURNS } from './turns';

type Skill = { id: string; name: string; attribute: string };
type Thought = { id: string; name: string; problem: string; solution?: string; effects: { when: string; bonus?: string; label?: string }[]; lines?: { clip?: string | null }[] };

const CLS: Record<string, string> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };
// The made-up player's levels, read (in the story) from how he talks.
const SHEET: Sheet = { begun: true, attributes: { Intellect: 3, Psyche: 4, Physique: 2, Motorics: 3 }, signature: 'empathy', learned: { conceptualization: 1, electrochemistry: 1, interfacing: 1 }, slots: 0, forgotten: 0 };
const HELD = { thoughtId: 'aces_high', state: 'internalizing', gainedAt: '2026-12-02T21:40:00Z', turnsLeft: 2, doneAt: null };
const FOUND = new Set(['aces_high', 'motorway_south', 'superstar_cop', 'col_do_ma_ma_daqua', 'caustic_echo']);
const SIGNED_IN = 'discokitDemoSignedIn';
const START = '2026-12-02T21:14:00Z';

let skills: Promise<Skill[]> | null = null;
let thoughts: Promise<Thought[]> | null = null;
const loadSkills = (f: typeof fetch) => (skills ??= f('/assets/skills/index.json').then((r) => r.json() as Promise<Skill[]>).catch(() => []));
const loadThoughts = (f: typeof fetch) => (thoughts ??= f('/assets/data/thoughts.json').then((r) => r.json() as Promise<Thought[]>).catch(() => []));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const progress = { xp: 435, into: 35, next: 100, earned: 4, spent: 3, available: 1 };
const levelOf = (list: Skill[], id: string) => { const s = list.find((x) => x.id === id); return s ? levelOn(SHEET, s as { id: string; attribute: Attribute }) : 3; };
const conditionOf = (list: Skill[]) => { const [h, m] = ['endurance', 'volition'].map((id) => levelOf(list, id)); return { health: { now: h, max: h }, morale: { now: m, max: m } }; };

// The demo thread as the server keeps it: your lines (with the plan and timing on them), the voices.
function savedTurns() {
  type Saved = Record<string, unknown>;
  const turns: Saved[] = [];
  let you: Saved | null = null;
  for (const l of LINES as Record<string, unknown>[]) {
    if (l.kind === 'you') turns.push((you = { who: 'You', id: null, cls: null, check: null, text: l.text, at: START, audio: null }));
    else if (l.kind === 'plan' && you) Object.assign(you, { plan: l.text, planWho: l.who });
    else if (l.kind === 'timing' && you) you.timing = { total: l.total, steps: l.steps };
    else if (l.kind === 'voice') turns.push({ who: l.who, id: l.id, cls: l.cls, check: l.check, text: l.text, at: START, audio: null });
  }
  return turns;
}

const cabinetEntry = (all: Thought[]) => {
  const t = all.find((x) => x.id === HELD.thoughtId);
  return t ? [{ ...HELD, name: t.name, problem: t.problem, solution: t.solution, effects: t.effects }] : [];
};

async function stats(f: typeof fetch) {
  const [list, all] = await Promise.all([loadSkills(f), loadThoughts(f)]);
  return {
    at: START,
    messages: 18342,
    skills: Object.fromEntries(list.map((s) => [s.id, { name: s.name, attribute: s.attribute, level: levelOf(list, s.id), z: 0, share: 4.1, evidence: [] }])),
    attributes: SHEET.attributes,
    sheet: { ...SHEET, bonus: {} },
    progress,
    condition: conditionOf(list),
    levels: Object.fromEntries(list.map((s) => [s.id, levelOf(list, s.id)])),
    cabinet: cabinetEntry(all),
  };
}

async function skillInfo(id: string, f: typeof fetch) {
  const card = (await f('/assets/data/skillCards.json').then((r) => r.json() as Promise<SkillCards>).catch(() => ({}) as SkillCards))[id];
  const level = levelOf(await loadSkills(f), id);
  return { id, ability: card?.ability ?? '', triggers: (card?.triggers ?? []).slice(0, 3), flaw: card?.flaw ?? '', level: { level, thoughts: [] }, evidence: [], record: skillRecord(savedTurns() as unknown as Turn[], id) };
}

async function cabinetView(f: typeof fetch) {
  const s = await stats(f);
  const all = await loadThoughts(f);
  return {
    attributes: s.attributes,
    ...s.condition,
    bonuses: [],
    progress,
    slots: { used: 1, open: 3, all: 12 },
    total: all.length,
    // One in a slot, the others it's found waiting.
    thoughts: all.filter((t) => t.id === HELD.thoughtId || FOUND.has(t.id)).map((t) => {
      const mine = t.id === HELD.thoughtId;
      return {
        id: t.id, name: t.name, problem: t.problem, solution: undefined, effects: t.effects.filter((e) => e.when === 'research'),
        state: mine ? HELD.state : 'gained', gainedAt: HELD.gainedAt, turnsLeft: mine ? HELD.turnsLeft : 4,
        percent: mine ? 50 : 0, lines: (t.lines ?? []).length, 
        pairs: 0, strength: 0, situations: [], evidence: [],
      };
    }),
  };
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let nextTurn = 0;

// A scripted turn, streamed one event per line with the pauses a real one has.
function turnStream(f: typeof fetch): Response {
  const turn = DEMO_TURNS[nextTurn++ % DEMO_TURNS.length];
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      const send = (e: unknown) => c.enqueue(encoder.encode(JSON.stringify(e) + '\n'));
      const list = await loadSkills(f);
      const speakers = turn.voices.map(({ id, name, cls }) => ({ id, name, cls }));
      const ids = new Set(speakers.map((s) => s.id));
      const ranking = [...list.filter((s) => ids.has(s.id)), ...list.filter((s) => !ids.has(s.id))].map((s, i) => ({ id: s.id, name: s.name, cls: CLS[s.attribute], score: +(0.92 - i * 0.03).toFixed(2) }));
      const steps: { label: string; ms: number; detail?: string; voice?: boolean; who?: { id: string; name: string; cls: string } }[] = [];
      const t0 = Date.now();
      await sleep(600);
      send({ type: 'thinking', stage: 'ranked', ranking, speakers, thoughts: [] });
      steps.push({ label: 'Matching by meaning (local MiniLM)', ms: 90, detail: 'skills and thoughts ranked by what you meant' });
      await sleep(700);
      send({ type: 'thinking', stage: 'remembered', count: 18 });
      steps.push({ label: 'Searching your messages', ms: 1400, detail: '18 found' });
      await sleep(500);
      send({ type: 'thinking', stage: 'planning' });
      await sleep(900);
      send({ type: 'tool', stage: 'call', id: 'd1', name: 'bash', what: turn.lookup.what, doing: turn.lookup.doing });
      await sleep(1300);
      send({ type: 'tool', stage: 'result', id: 'd1', name: 'bash', result: turn.lookup.result, size: 4120 });
      steps.push({ label: `Lookup: ${turn.lookup.doing}`, ms: 1300, detail: 'bash, 4,120 characters back' });
      await sleep(1100);
      send({ type: 'plan', text: turn.plan, who: speakers });
      steps.push({ label: 'Thinking it through, in all', ms: 3800, detail: 'the demo, scripted' });
      await sleep(400);
      send({ type: 'thinking', stage: 'writing' });
      await sleep(1400);
      steps.push({ label: 'SubQ, writing the lines', ms: 1400, detail: 'the demo, scripted' });
      for (const [i, voice] of turn.voices.entries()) {
        send({ type: 'voice', voice: { skill: voice.name, id: voice.id, attribute: voice.cls === 'thought' ? 'Thought' : '', cls: voice.cls, portrait: null, check: voice.check, text: voice.text } });
        send({ type: 'audio', index: i, url: null });
        steps.push({ label: `Voice ${i + 1}: ${voice.name}`, ms: 900 * (i + 1), detail: 'no voices in the demo', voice: true, who: { id: voice.id, name: voice.name, cls: voice.cls } });
        await sleep(300);
      }
      send({ type: 'options', options: turn.options });
      send({ type: 'context', context: context() });
      send({ type: 'timing', total: Date.now() - t0, steps });
      c.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } });
}

const context = () => contextInfo(savedTurns() as never, null, -1, 685141, null);

const ENV = [
  { key: 'SUBQ_API_KEY', label: 'SubQ API key', note: 'SubQ Savant writes every turn.', secret: true },
  { key: 'HF_TOKEN', label: 'Hugging Face token', note: 'A read token, so Pocket TTS can clone the voices.', secret: true },
  { key: 'LIFE_TTS', label: 'Voices', note: 'Pocket: local and free. Inworld: hosted.', secret: false, choices: ['pocket', 'inworld'] },
  { key: 'LIFE_PLAYER_NAME', label: 'Your name', note: 'What the skills call you.', secret: false, restart: true },
  { key: 'LIFE_OWNER_HANDLES', label: 'Your handles', note: 'Comma-separated: your own accounts in log.', secret: false, restart: true },
];
const ENV_VALUES = [
  { key: 'SUBQ_API_KEY', set: false, value: null },
  { key: 'HF_TOKEN', set: false, value: null },
  { key: 'LIFE_TTS', set: true, value: 'pocket' },
  { key: 'LIFE_PLAYER_NAME', set: true, value: 'Alex' },
  { key: 'LIFE_OWNER_HANDLES', set: true, value: 'alexwrites, alex.k' },
];

const logStatus = () => (localStorage.getItem(SIGNED_IN) === '1' ? { mode: 'hosted', local: false, signedIn: true } : { mode: 'none', local: false, signedIn: false });

// "Sign in with log" in the demo: signed in to the made-up player, straight back to the game.
export function demoSignIn(): void {
  localStorage.setItem(SIGNED_IN, '1');
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign('/?log=signedIn');
}

export async function demoAnswer(path: string, method: string, f: typeof fetch): Promise<Response> {
  const route = path.split('?')[0];
  if (route === '/api/session') return json({ id: 1, startedAt: START, turns: savedTurns(), options: OPTIONS, cabinet: cabinetEntry(await loadThoughts(f)), summary: null, summaryUpTo: -1 });
  if (route === '/api/turn') return method === 'POST' ? turnStream(f) : json(null);
  if (route === '/api/journal') return json(journalOf([{ id: 1, open: true, turns: savedTurns() as never, options: OPTIONS as never, settled: null }], {}));
  if (route === '/api/stats') return json(await stats(f));
  if (route === '/api/skill') return json(await skillInfo(new URLSearchParams(path.split('?')[1]).get('id') ?? '', f));
  if (route === '/api/cabinet') return json(await cabinetView(f));
  if (route === '/api/context') return json(context());
  if (route === '/api/people') return json([]);
  if (route === '/api/weights') {
    if (method === 'POST') return json({ ok: true, skills: {}, thoughts: {} });
    const [list, all] = await Promise.all([loadSkills(f), loadThoughts(f)]);
    return json({ skills: list.map((s) => ({ id: s.id, name: s.name, cls: CLS[s.attribute], weight: 1 })), thoughts: all.map((t) => ({ id: t.id, name: t.name, found: FOUND.has(t.id), weight: 1 })) });
  }
  if (route === '/api/threads') {
    if (method === 'POST') return json({ ok: true, id: 1 });
    return json([
      { id: 1, startedAt: START, lastAt: START, lines: 6, title: "I've started four side projects this year and finished none of them.", last: 'Bring it down rough. Bring it down anyway.', open: true },
      { id: 2, startedAt: '2026-11-28T19:02:00Z', lastAt: '2026-11-28T19:40:00Z', lines: 14, title: 'Should I move to Lisbon for the winter?', last: 'The rent is a number. The loneliness is not.', open: false },
    ]);
  }
  if (route.startsWith('/api/threads/open') || route === '/api/session/new') return json({ ok: true, id: 1 });
  if (route === '/api/character') return json({ ok: false, error: 'This is the demo: your own game saves', progress });
  if (route.startsWith('/api/cabinet/')) return json({ ok: false, error: 'The demo cabinet is read-only: get DiscoKit to grow your own.' });
  if (route === '/api/log/status') return json(logStatus());
  if (route === '/api/log/signout') {
    localStorage.removeItem(SIGNED_IN);
    return json(logStatus());
  }
  if (route === '/api/env') return method === 'POST' ? json({ error: 'In the demo there is nothing to save: your keys live on your own computer.' }, 403) : json({ settings: ENV, values: ENV_VALUES });
  return json({ error: 'Not in the demo' }, 404);
}

// Answer /api calls in the page from now on; everything else goes out as usual.
export function installDemoApi(): void {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const { pathname, search, origin } = new URL(url, location.href);
    if (origin === location.origin && pathname.startsWith('/api/')) return demoAnswer(pathname + search, (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(), real);
    return real(input, init);
  };
}
