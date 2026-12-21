// A turn, played in the player's browser (the web version on Cloudflare Pages). The same game
// as on a computer, from the engine's own pieces (prompts, checks, the reply parser); what
// differs is where things come from: the player's messages from their log, through log's
// hosted server (/api/log/call), and SubQ Savant with the player's own key (/api/subq).
// Cloudflare only relays. Loaded after the page has set globalThis.__discokitPlayer, so the
// prompts carry the player's own name.
import { buildPrefix } from '../../../../engine/prompt/prefix.ts';
import { turnBrief } from '../../../../engine/prompt/brief.ts';
import { planSystem, PERFORM_PLAN } from '../../../../engine/prompt/plan.ts';
import { overused } from '../../../../engine/prompt/repetition.ts';
import { recentHistory, threadMessages } from '../../../../engine/prompt/history.ts';
import { scenesForPrompt, sceneOutline, sceneText, type Scene } from '../../../../engine/prompt/scenes.ts';
import { recentVoices, shortlist, castAsk, parseCast, sectionOf } from '../../../../engine/prompt/cast.ts';
import { runsForPrompt, runText, type Run } from '../../../../engine/prompt/runs.ts';
import { emptySettled, settledForPrompt, updateSettled, type Settled } from '../../../../engine/prompt/settled.ts';
import { beatOf, fullScenes, ledgerForPlan, scenesShown, scenesWithLedger, updateLedger, type LedgerEntry } from '../../../../engine/prompt/ledger.ts';
import { parseReply, type Reply } from '../../../../engine/subq/parse.ts';
import { passiveChecks, passiveLabel, rollCheck, difficultyOf } from '../../../../engine/game/checks.ts';
import { ASKS, CRISIS, DIRECT, LOST, ABOUT_ME, NEVER_SAY, EXCLUDE } from '../../../../engine/constants/patterns.ts';
import { SHAPES_MANY, SHAPES_ONE, SHAPE_DIRECT } from '../../../../engine/constants/shapes.ts';
import { ATTR_CLASS } from '../../../../engine/constants/checks.ts';
import { PLAYER } from '../../../../engine/config/player.ts';
import { bm25 } from '../../../../engine/utils/bm25.ts';
import { pickOne } from '../../../../engine/utils/random.ts';
import { unbracket, words, tokensOf } from '../../../../engine/utils/text.ts';
import type { Cast, ChatMessage, Check, Option, Skill, SkillCards, SkillRank, Thought, ToolCall, Turn } from '../../../../engine/types/index.ts';

export type Emit = (event: Record<string, unknown>) => void;

// ---- the game's data, as the web build ships it (scripts/buildWeb.ts) ----
export interface GameData {
  skills: Skill[];
  cards: SkillCards;
  cast: Cast;
  beats: string[];
  thoughts: Thought[];
}

let data: Promise<GameData> | null = null;
export function gameData(): Promise<GameData> {
  data ??= (async () => {
    const get = <T,>(path: string) => fetch(path).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`${path}: ${r.status}`))));
    const [skills, cards, lines, beats, thoughts] = await Promise.all([
      get<Skill[]>('/assets/skills/index.json'),
      get<SkillCards>('/assets/data/skillCards.json'),
      get<Record<string, [string, string][]>>('/assets/data/cast.json'),
      get<string[]>('/assets/data/beats.json'),
      get<Thought[]>('/assets/data/thoughts.json'),
    ]);
    const cast: Cast = new Map(
      skills.map((s) => {
        const own = (lines[s.id] ?? []).map(([text, conversation]) => ({ text, conversation, clip: null }));
        return [s.id, { skill: s, lines: own, score: bm25(own.map((l) => words(l.text))), distinct: [] }];
      }),
    );
    return { skills, cards, cast, beats, thoughts };
  })();
  data.catch(() => (data = null));
  return data;
}

// The game's scenes (scripts/buildSite.ts), matched by words: how moments like this unfold.
let scenesData: Promise<{ scenes: Scene[]; score: (q: string[]) => number[] }> | null = null;
async function scenesFor(text: string, n = 3): Promise<Scene[]> {
  try {
    scenesData ??= fetch('/assets/data/scenes.json').then((r) => r.json() as Promise<Scene[]>).then((scenes) => ({ scenes, score: bm25(scenes.map((s) => words(sceneText(s)))) }));
    const { scenes, score } = await scenesData;
    const s = score(words(text));
    const out: Scene[] = [];
    const titles = new Set<string>();
    for (const i of [...s.keys()].sort((a, b) => s[b] - s[a])) {
      if (s[i] <= 0 || titles.has(scenes[i].title)) continue;
      titles.add(scenes[i].title);
      out.push(scenes[i]);
      if (out.length >= n) break;
    }
    return out;
  } catch {
    scenesData = null;
    return [];
  }
}

// The game's runs of skills talking to each other (scripts/buildSite.ts), matched by words:
// the two closest of four lines or more, and one long one, as examples for THE EXCHANGE.
let runsData: Promise<{ runs: Run[]; score: (q: string[]) => number[] }> | null = null;
async function runsFor(text: string): Promise<Run[]> {
  try {
    runsData ??= fetch('/assets/data/runs.json').then((r) => r.json() as Promise<Run[]>).then((runs) => ({ runs, score: bm25(runs.map((r) => words(runText(r)))) }));
    const { runs, score } = await runsData;
    const s = score(words(text));
    const close = [...s.keys()].filter((i) => runs[i].lines.length >= 4).sort((a, b) => s[b] - s[a]).slice(0, 2).map((i) => runs[i]);
    const long = runs.filter((r) => r.lines.length >= 7 && !close.includes(r));
    return long.length ? [...close, long[Math.floor(Math.random() * long.length)]] : close;
  } catch {
    runsData = null;
    return [];
  }
}

// ---- the player's log, through log's hosted server ----
export async function callLog(name: string, args: Record<string, unknown>): Promise<string> {
  const res = await fetch('/api/log/call', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, arguments: args }) });
  const body = (await res.json().catch(() => ({}))) as { text?: string; isError?: boolean; error?: string };
  if (!res.ok || body.isError) throw new Error(body.error ?? body.text ?? `log answered ${res.status}`);
  return body.text ?? '';
}

type Hit = { chunk?: { at?: string; platform?: string; with?: string[]; text?: string } };
const day = (at?: string) => (at ?? '').slice(0, 10);
const mine = (who: string) => who === 'You' || who.toLowerCase() === PLAYER.toLowerCase();

// Search hits as the lines the brief and the tools show.
function hitLines(text: string): string[] {
  const parsed = JSON.parse(text) as { hits?: Hit[] };
  return (parsed.hits ?? [])
    .filter((h) => h.chunk?.text && !EXCLUDE.test(h.chunk.text))
    .map((h) => {
      const c = h.chunk!;
      // People as log names them (engine/prompt/people.ts): the player by name, everyone else by @handle.
      const lines = c.text!.split('\n').filter((l) => !/^\(\d+ more line/.test(l)).map((l) => l.replace(/^@([^:]+):\s?/, (_, who: string) => `${mine(who) ? PLAYER : `@${who}`}: `));
      return `${day(c.at)} ${c.platform ?? ''}${c.with?.length ? ` with ${c.with.slice(0, 3).join(', ')}` : ''}: ${lines.join(' / ')}`;
    });
}

export const searchMessages = async (query: string, limit = 24, extra: Record<string, unknown> = {}) => hitLines(await callLog('search', { query, limit, full: true, ...extra }));

// The player's own latest messages (log's saidBy, under their name).
export async function ownLatest(limit = 30): Promise<string[]> {
  const text = await callLog('saidBy', { name: PLAYER, limit });
  try {
    type Row = { platform?: string; chat?: string; sentAt?: string; text?: string };
    const parsed = JSON.parse(text) as unknown;
    const list = (Array.isArray(parsed) ? parsed : ((parsed as { rows?: unknown[] }).rows ?? [])) as Row[];
    return list.filter((r) => r.text && !EXCLUDE.test(r.text)).map((r) => `${day(r.sentAt)} ${r.platform ?? ''}${r.chat ? ` in ${r.chat}` : ''}: ${PLAYER}: ${r.text}`);
  } catch {
    return text.split('\n').filter(Boolean).slice(0, limit);
  }
}

// ---- SubQ Savant, with the player's own key ----
const MODEL = 'subq-savant-1.4';
const REPLY_TOKENS = 16000;

type Usage = { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
type SavantOut = { text: string; usage: Usage; finish?: string; message: { content?: string | null; tool_calls?: ToolCall[] } };

async function savant(key: string, messages: ChatMessage[], maxTokens: number, tools: unknown[] | null = null, toolChoice: string | null = null): Promise<SavantOut> {
  const res = await fetch('/api/subq', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-subq-key': key },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, ...(tools ? { tools } : {}), ...(tools && toolChoice ? { tool_choice: toolChoice } : {}) }),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'SubQ refused your key: check it in Settings › Environment' : `SubQ ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { usage?: Usage; choices?: { message?: SavantOut['message']; finish_reason?: string }[] };
  const message = body.choices?.[0]?.message ?? {};
  return { text: String(message.content ?? '').trim(), usage: body.usage ?? {}, finish: body.choices?.[0]?.finish_reason, message };
}

// The tools SubQ has on the web: the player's own log, read-only.
const about = { about: { type: 'string', description: `A few plain words saying what this call does, shown to ${PLAYER} while it runs.` } };
const WEB_TOOLS = [
  { type: 'function', function: { name: 'search_messages', description: `Search ${PLAYER}'s own messages (Discord, X, Instagram, Telegram, Slack, LinkedIn and more, through log) by meaning and words. Returns the conversations, dated.`, parameters: { type: 'object', properties: { ...about, query: { type: 'string' }, limit: { type: 'number', description: '1 to 40, default 12' }, with: { type: 'string', description: 'only conversations with this person' }, after: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'latest_messages', description: `${PLAYER}'s own most recent messages anywhere, newest first.`, parameters: { type: 'object', properties: { ...about, limit: { type: 'number', description: 'up to 100, default 30' } } } } },
];
const WEB_TOOLS_TEXT = `TOOLS: YOU CAN READ ${PLAYER.toUpperCase()}'S MESSAGES
The skills are voices, but you, writing them, can look things up in ${PLAYER}'s own messages through log, and it works. Use it.
- search_messages "<what>": his conversations about something, dated, with who they were with. latest_messages: what he's said most recently, anywhere.
- When ${PLAYER} asks you to look at, find, check or remember anything, search first, then the skills speak from what you actually found: the real names, dates and words. Never invent them.
- A skill never says it can't see. If a search came back empty, a skill says so plainly.
- Give every call an \`about\`: a few plain words saying what it does ("searching for the newsletter"). ${PLAYER} sees it while it runs.
`;

const describe = (name: string, args: Record<string, unknown>) =>
  name === 'search_messages'
    ? { doing: String(args.about ?? `Searching your messages for ${String(args.query ?? '').slice(0, 40)}`), what: `log search "${String(args.query ?? '')}"` }
    : { doing: String(args.about ?? 'Reading your latest messages'), what: 'log saidBy (your latest messages)' };

async function runTool(name: string, args: Record<string, unknown>): Promise<string> {
  try {
    if (name === 'search_messages') {
      const lines = await searchMessages(String(args.query ?? ''), Math.min(40, Number(args.limit) || 12), { ...(args.with ? { with: args.with } : {}), ...(args.after ? { after: args.after } : {}) });
      return lines.length ? lines.join('\n') : 'Nothing found.';
    }
    if (name === 'latest_messages') return (await ownLatest(Math.min(100, Number(args.limit) || 30))).join('\n') || 'Nothing found.';
    return `No such tool: ${name}`;
  } catch (e) {
    return `Failed: ${(e as Error).message}`;
  }
}

type Step = { label: string; ms: number; detail?: string; voice?: boolean };

// A pass that may look things up first, then answers; every lookup shown as it happens.
async function withTools(key: string, messages: ChatMessage[], maxTokens: number, emit: Emit, mustUse: boolean, timing: Step[], final: string, label: string): Promise<SavantOut & { convo: ChatMessage[] }> {
  const convo = [...messages];
  const seen = new Map<string, number>();
  let nudged = false;
  for (let round = 0; round < 6; round++) {
    const last = round === 5;
    if (last) convo.push({ role: 'system', content: `That is all the looking up for this turn. Now write the final reply from what you found: ${final}, no more tool calls.` });
    const at = Date.now();
    const out = await savant(key, convo, maxTokens, WEB_TOOLS, last ? 'none' : null);
    const calls = out.message.tool_calls ?? [];
    timing.push({ label: `${label}, round ${round + 1}`, ms: Date.now() - at, detail: `${(out.usage.prompt_tokens ?? 0).toLocaleString()} tokens in, ${(out.usage.completion_tokens ?? 0).toLocaleString()} out${calls.length ? `; asked for ${calls.length} lookups` : ''}` });
    if (!calls.length && mustUse && !nudged && round === 0) {
      nudged = true;
      convo.push({ role: 'system', content: `You answered without looking anything up, but ${PLAYER} asked you to. Call search_messages or latest_messages first.` });
      continue;
    }
    if (!calls.length || last) return { ...out, convo };
    convo.push({ role: 'assistant', content: out.message.content ?? null, tool_calls: calls });
    for (const c of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(c.function?.arguments || '{}') as Record<string, unknown>; } catch {}
      const name = c.function?.name ?? '';
      const k = `${name}|${JSON.stringify({ ...args, about: undefined })}`;
      const times = (seen.get(k) ?? 0) + 1;
      seen.set(k, times);
      if (times >= 3) { convo.push({ role: 'tool', tool_call_id: c.id, content: 'Not run: you made this exact call twice already. Write the reply now.' }); continue; }
      const said = describe(name, args);
      emit({ type: 'tool', stage: 'call', id: c.id, name, args, what: said.what, doing: said.doing });
      const t = Date.now();
      const result = await runTool(name, args);
      timing.push({ label: `Lookup: ${said.doing}`, ms: Date.now() - t, detail: `${name}, ${result.length.toLocaleString()} characters back` });
      emit({ type: 'tool', stage: 'result', id: c.id, name, result: result.slice(0, 1500), size: result.length });
      convo.push({ role: 'tool', tool_call_id: c.id, content: result.slice(0, 30000) });
    }
  }
  throw new Error('SubQ kept looking things up without answering');
}

// ---- the turn ----
export interface TurnInput {
  say?: string;
  option?: Option | null;
  opening?: boolean;
  thread: Turn[];
  levels: Record<string, number>;
  // His weight for each skill (0 to 3), from the character page.
  weights?: Record<string, number>;
  cabinet: { thoughtId: string; state: string; turnsLeft: number }[];
  subqKey: string;
  // The reference scenes this thread follows, and the beats hit (engine/prompt/ledger.ts).
  ledger?: LedgerEntry[];
  // What's settled in this thread, and what's already been put to him (engine/prompt/settled.ts).
  settled?: Settled | null;
}

export interface TurnOutput {
  you: Turn | null;
  voices: Turn[];
  options: Option[];
  thought: Thought | null; // newly offered, to gain
  ledger: LedgerEntry[];
  settled: Settled;
}

const clsOf = (skills: Skill[]) => (id: string) => {
  const a = skills.find((s) => s.id === id)?.attribute;
  return a ? ATTR_CLASS[a] : undefined;
};

export async function runWebTurn(input: TurnInput, emit: Emit): Promise<TurnOutput> {
  if (!input.subqKey) throw new Error('Put your SubQ API key in Settings › Environment first');
  const { skills, cards, cast, beats, thoughts } = await gameData();
  const levelOf = (id: string) => input.levels[id] ?? 3;
  const started = Date.now();
  const timing: Step[] = [];
  let said: string | null = null;
  let check: Check | null = null;
  if (input.option) {
    said = input.option.text;
    if (input.option.skill) {
      check = rollCheck(input.option as Option & { skill: string }, levelOf(input.option.id ?? ''));
      emit({ type: 'check', check });
    }
  } else if (!input.opening) said = String(input.say ?? '').trim();
  if (!input.opening && !said) throw new Error('say something');

  // Ranked by words (the web has no local meaning model), as the game does without it.
  const lately = input.opening ? await ownLatest(25).catch(() => []) : [];
  const about = said ?? lately.join(' ');
  const q = words(about);
  const raw = skills.map((s) => {
    const top = [...cast.get(s.id)!.score(q)].sort((a, b) => b - a).slice(0, 5);
    return { id: s.id, name: s.name, words: top.reduce((a, b) => a + b, 0) / 5, score: 0 };
  });
  const wTop = Math.max(0.001, ...raw.map((r) => r.words));
  const ranking: SkillRank[] = raw.map((r) => ({ ...r, score: r.words / wTop })).sort((a, b) => b.score - a.score);
  const draw = () => {
    const pool = ranking.map((r, i) => ({ r, w: (i < 8 ? 8 - i : 0.6) * (0.5 + Math.random()) * (0.55 + levelOf(r.id) * 0.15) }));
    const n = 2 + Math.floor(Math.random() * 3);
    const out: SkillRank[] = [];
    while (out.length < n && pool.length) {
      let pick = Math.random() * pool.reduce((s, p) => s + p.w, 0);
      const i = pool.findIndex((p) => (pick -= p.w) <= 0);
      out.push(pool.splice(i < 0 ? 0 : i, 1)[0].r);
    }
    return out;
  };
  const volition = ranking.find((r) => r.id === 'volition')!;
  const fixed = !!input.opening || (!!said && CRISIS.test(said));
  const forced = check ? [ranking.find((r) => r.id === check!.id)!] : [];
  const drawn = fixed ? [volition] : check ? [forced[0], ...draw().filter((r) => r.id !== check!.id).slice(0, 2)] : draw();
  const recent = recentVoices(input.thread);
  const tune = { level: levelOf, weight: (id: string) => { const w = Number(input.weights?.[id]); return Number.isFinite(w) ? Math.min(3, Math.max(0, w)) : 1; } };
  const candidates = fixed ? drawn : shortlist(ranking, drawn, forced, recent, tune);
  const cls = clsOf(skills);

  const memAt = Date.now();
  const memories = said && !EXCLUDE.test(said) ? await searchMessages(said, 24).catch(() => []) : [];
  timing.push({ label: 'Searching your messages (log)', ms: Date.now() - memAt, detail: `${memories.length} found` });
  emit({ type: 'thinking', stage: 'remembered', count: memories.length });
  const asked = !!said && ASKS.test(said);
  const lost = !!said && LOST.test(said);
  const lastYours = input.thread.filter((t) => t.who === 'You').slice(-3).map((t) => t.text);
  const circling = lastYours.length >= 3 && lastYours.every((t) => ABOUT_ME.test(t) && !ASKS.test(t));
  const thoughtOf = (id: string) => thoughts.find((t) => t.id === id);
  const cabinetNow = input.cabinet.map((r) => ({ r, t: thoughtOf(r.thoughtId) })).filter((x) => x.t).map(({ r, t }) => (r.state === 'internalized' ? `${t!.name} (internalized, his now): ${t!.solution ?? t!.problem}` : `${t!.name} (internalizing, ${r.turnsLeft} turns left): ${t!.problem}`));
  const you: Turn | null = said ? { who: 'You', text: said, check, at: new Date().toISOString() } : null;

  // Think first: what's going on, what's true, the answer. Then, from that, who speaks.
  let speakers = drawn;
  let plan: string | null = null;
  const runsPrompt = said && !input.opening ? runsForPrompt(await runsFor(about)) : '';
  if (said && !input.opening) {
    emit({ type: 'thinking', stage: 'planning' });
    const castText = fixed ? `This turn's speaker: ${drawn.map((sp) => sp.name).join(', ')}.` : castAsk(candidates, cards, forced, [], recent, tune);
    const think: ChatMessage[] = [
      { role: 'system', content: planSystem(WEB_TOOLS_TEXT) },
      ...threadMessages(input.thread.slice(-40)),
      { role: 'user', content: said },
      { role: 'system', content: [memories.length ? `From his messages, about what he just said:\n${memories.join('\n')}` : '', cabinetNow.length ? `His Thought Cabinet:\n${cabinetNow.map((x) => `- ${x}`).join('\n')}` : '', settledForPrompt(input.settled), castText, ledgerForPlan(input.ledger ?? []), runsPrompt, lost ? 'He could not follow the last turn: the answer must be plain enough to say in two short sentences.' : '', circling ? 'This has circled for several turns. The plan must move it forward: a concrete step, or a close.' : '', asked ? "He asked you to look something up: call the tools now, and put what you found under WHAT'S TRUE." : ''].filter(Boolean).join('\n\n') },
    ];
    const t = await withTools(input.subqKey, think, 12000, emit, asked, timing, 'plain text under the headings', 'Thinking');
    plan = t.text || null;
    const chose = plan && !fixed ? parseCast(plan, candidates, forced, []) : null;
    if (chose) speakers = chose.speakers;
  }
  const names = speakers.map((s) => s.name);
  emit({ type: 'thinking', stage: 'ranked', ranking: ranking.map((r) => ({ id: r.id, name: r.name, cls: cls(r.id), score: +r.score.toFixed(2) })), speakers: speakers.map((s) => ({ id: s.id, name: s.name, cls: cls(s.id) })), thoughts: [] });

  // Scenes from the game like this moment, matched on what the plan worked out it's about.
  const reading = plan ? `${sectionOf(plan, "WHAT HE'S REALLY ASKING")} ${sectionOf(plan, 'THE ANSWER')}`.trim() : '';
  const matched = await scenesFor(reading || about);
  // With the ledger's: the reference scenes this thread has been following come back, each
  // whole and raw with every conversation it leads to (scripts/buildSite.ts writes them).
  const ledgerBefore = input.ledger ?? [];
  const scenes = scenesWithLedger(matched, ledgerBefore);
  const conversation = (c: number) => fetch(`/assets/data/conversations/${c}.txt`).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  const fullText = await fullScenes(scenes, conversation);
  const scenesPrompt = scenesForPrompt(scenes, fullText);
  const turnNo = input.thread.filter((t) => t.who === 'You').length + 1;
  const { settled, added } = plan ? updateSettled(input.settled, plan, turnNo) : { settled: input.settled ?? emptySettled(), added: [] as string[] };
  const ledger = updateLedger(ledgerBefore, matched, plan ? beatOf(sectionOf(plan, 'THE BEAT'), sectionOf(plan, "WHAT HE'S REALLY ASKING")) : '', turnNo);

  const spoke = input.thread.filter((t) => t.who !== 'You' && t.who !== 'Thought');
  const { phrases, tics } = overused(spoke.slice(-40).map((t) => t.text));
  const ownLately = names.map((n) => { const m = spoke.filter((t) => t.who === n).slice(-3).map((t) => `  · ${t.text.slice(0, 220)}`); return m.length ? `${n} lately:\n${m.join('\n')}` : ''; }).filter(Boolean);
  const direct = !!said && (DIRECT.test(said.trim()) || asked);
  const shape = pickOne(direct ? [SHAPE_DIRECT] : names.length > 1 ? SHAPES_MANY : SHAPES_ONE);
  const stakes = 0.4;
  const passives = passiveChecks(speakers, check, stakes, levelOf);
  const brief = turnBrief({
    opening: !!input.opening, names, lately, check, message: said, ranking, speakers, cards, passives, levelOf, meaning: null,
    thinking: null, thinkingEvidence: [], stakes, lost, circling, direct, shape, ownLately, phrases, tics,
    stats: null, skills, pairs: [], memories, cabinetNow, asked, scenes: scenesPrompt,
  });

  const prefix = buildPrefix(cast, thoughts, beats, cards, { life: [], toolsText: WEB_TOOLS_TEXT });
  const messages: ChatMessage[] = [{ role: 'system', content: prefix.text }, ...recentHistory(input.thread)];
  if (said) messages.push({ role: 'user', content: said });
  messages.push({ role: 'system', content: brief });
  if (plan) {
    const planWho = speakers.map((sp) => ({ id: sp.id, name: sp.name, cls: cls(sp.id) }));
    const shown = scenes.length ? `${plan}\n${scenesShown(scenes, fullText, ledger, sceneOutline)}` : plan;
    emit({ type: 'plan', text: shown, who: planWho });
    if (added.length) emit({ type: 'remembered', items: added });
    if (you) Object.assign(you, { plan: shown, planWho });
    const settledText = settledForPrompt(settled);
    messages.push({ role: 'system', content: `${settledText ? `${settledText}\n\n` : ''}${runsPrompt ? `${runsPrompt}\n\n` : ''}${PERFORM_PLAN}\n\n${plan}` });
  }

  emit({ type: 'thinking', stage: 'writing' });
  const writeAt = Date.now();
  let out = plan ? await savant(input.subqKey, messages, REPLY_TOKENS) : await withTools(input.subqKey, messages, REPLY_TOKENS, emit, asked, timing, 'JSON only', 'SubQ');
  timing.push({ label: 'SubQ, writing the lines', ms: Date.now() - writeAt, detail: `${(out.usage.prompt_tokens ?? 0).toLocaleString()} tokens in (${(out.usage.prompt_tokens_details?.cached_tokens ?? 0).toLocaleString()} cached)` });
  let reply: Reply;
  try {
    reply = parseReply(out.text);
  } catch (e) {
    const again: ChatMessage[] = [...messages, { role: 'assistant', content: out.text || '(empty)' }, { role: 'system', content: `That reply wasn't valid JSON (${out.finish === 'length' ? 'it was cut off' : (e as Error).message}). Send the whole reply again as valid JSON only, shorter if it needs to be, with no bare double quotes inside strings.` }];
    out = await savant(input.subqKey, again, REPLY_TOKENS);
    reply = parseReply(out.text);
  }

  const voices: Turn[] = [];
  for (const l of reply.lines ?? []) {
    const skill = skills.find((s) => s.name.toLowerCase() === String(l.skill ?? '').toLowerCase());
    const shown = unbracket(String(l.text ?? '').replace(/^["“]|["”]$/g, '').trim());
    if (!skill || !shown || NEVER_SAY.test(shown)) continue;
    const c = ATTR_CLASS[skill.attribute];
    const label = passives.get(skill.id)?.label ?? (check && skill.id === check.id ? `${check.difficulty}: ${check.success ? 'Success' : 'Failure'}` : `${passiveLabel(levelOf(skill.id))}: Success`);
    emit({ type: 'voice', voice: { skill: skill.name, id: skill.id, attribute: skill.attribute, cls: c, portrait: `skills/${skill.portrait}`, check: label, text: shown } });
    emit({ type: 'audio', index: voices.length, url: null });
    voices.push({ who: skill.name, id: skill.id, cls: c, check: label, text: shown, at: new Date().toISOString(), audio: null });
  }
  const options = (reply.options ?? [])
    .filter((o): o is typeof o & { text: string } => !!o?.text && !NEVER_SAY.test(o.text))
    .slice(0, 5)
    .map((o): Option => {
      const skill = o.skill ? skills.find((s) => s.name.toLowerCase() === String(o.skill).toLowerCase()) : undefined;
      const [difficulty, target] = difficultyOf(o.difficulty);
      return skill ? { text: o.text, skill: skill.name, id: skill.id, cls: ATTR_CLASS[skill.attribute], difficulty, target, level: levelOf(skill.id), red: !!o.red } : { text: o.text };
    });
  emit({ type: 'options', options });
  const total = Date.now() - started;
  emit({ type: 'context', context: { total: prefix.tokens + tokensOf(input.thread.map((t) => t.text).join('\n')), fixed: prefix.tokens, summary: 0, turns: tokensOf(input.thread.map((t) => t.text).join('\n')), turnCount: input.thread.length, compacted: 0, compactAt: 2_000_000, window: 4_000_000, untilCompaction: Math.max(0, 2_000_000 - prefix.tokens), lastPrompt: out.usage.prompt_tokens ?? null } });
  emit({ type: 'timing', total, steps: timing });
  if (you) you.timing = { total, steps: timing };
  const offered = thoughtOf(String(reply.thought ?? ''));
  return { you, voices, options, thought: offered && !input.cabinet.some((r) => r.thoughtId === offered.id) ? offered : null, ledger, settled };
}
