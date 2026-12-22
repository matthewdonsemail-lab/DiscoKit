// His replies, and what they add up to. Every reply he gives, picked or typed, is read by the
// thinking pass as somebody he's being and a side he's taking; both are kept in the turn's
// plan, so there is nothing else to store. The voices remember which side he took, and a self
// he keeps choosing comes to a head: THE RECKONING, where it turns into a thought he holds and
// the one real thing it was all leading to. Pure: on a computer and in a browser.
import { CHECK_KINDS, MENUS, REPLY_KINDS, SELVES, type Manner, type ReplyKind, type Self } from '../constants/choices.ts';
import { sectionOf } from './cast.ts';
import type { Odd, Option, Skill, Turn } from '../types/index.ts';

export const RECKONING = 4; // the same self this many times

export interface Move {
  turn: number; // his turn in the thread, 1 first
  text: string;
  self: Self | null;
  backed: string[]; // skill ids
  shut: string[];
}

type Named = Pick<Skill, 'id' | 'name'>;
const named = (text: string, skills: Named[]) => (/^\W*none\b/i.test(text) ? [] : skills.filter((s) => text.toLowerCase().includes(s.name.toLowerCase())).map((s) => s.id));
const clip = (t: string) => t.replace(/\s+/g, ' ').trim().replace(/^"([^"]*)"$/, '$1').slice(0, 110);

// What the plan made of one reply.
export function moveIn(plan: string | null | undefined, text: string, turn: number, skills: Named[]): Move {
  const read = (head: string) => (plan ? sectionOf(plan, head).split('\n').find((l) => l.trim()) ?? '' : '');
  const being = read("WHO HE'S BEING").toLowerCase();
  const self = SELVES.map((s) => ({ s, at: being.indexOf(s.name.toLowerCase()) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.s ?? null;
  // Said while he's hurting, it's how he feels and not a part he's playing: it never counts.
  const hurting = /\bquiet\b/i.test(read('THE TONE').slice(0, 40));
  return { turn, text: clip(text), self: hurting || /^\W*none\b/.test(being) ? null : self, backed: named(read('SIDED WITH'), skills), shut: named(read('SHUT DOWN'), skills) };
}

export const movesOf = (turns: Turn[], skills: Named[]): Move[] => turns.filter((t) => t.who === 'You').map((t, i) => moveIn(t.plan, t.text, i + 1, skills));

const timesAs = (moves: Move[], s: Self) => moves.filter((m) => m.self?.id === s.id);
// Has the last move brought its self to a head?
export function reckoning(moves: Move[]): { self: Self; times: Move[] } | null {
  const self = moves.at(-1)?.self;
  const times = self ? timesAs(moves, self) : [];
  return self && times.length % RECKONING === 0 ? { self, times: times.slice(-RECKONING) } : null;
}

// For each skill: how often he's backed it, less how often he's shut it down.
export function standing(moves: Move[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of moves) {
    for (const id of m.backed) out.set(id, (out.get(id) ?? 0) + 1);
    for (const id of m.shut) out.set(id, (out.get(id) ?? 0) - 1);
  }
  return out;
}

// A skill he's backed twice makes its checks easier; one he's shut down twice, harder.
export function standingOdds(moves: Move[]): (id: string) => Odd | null {
  const at = standing(moves);
  return (id) => {
    const n = at.get(id) ?? 0;
    if (Math.abs(n) < 2) return null;
    const turn = moves.filter((m) => (n > 0 ? m.backed : m.shut).includes(id)).at(-1)!.turn;
    return n > 0 ? { turn, why: 'You took its side', shift: -1 } : { turn, why: 'You keep shutting it up', shift: 1 };
  };
}

// What the thinking pass is told: what he passed over, the selves, and which is about to tip.
export function choicesForPlan(said: string, offered: Option[], before: Move[]): string {
  const picked = offered.some((o) => o.text === said);
  const passed = offered.filter((o) => o.text !== said && o.failedAt == null).slice(0, 5);
  const close = SELVES.filter((s) => timesAs(before, s).length % RECKONING === RECKONING - 1);
  const counts = SELVES.map((s) => ({ s, n: timesAs(before, s).length })).filter((x) => x.n);
  return `HIS CHOICES. What he says is a choice, and it has consequences.${passed.length ? ` ${picked ? 'He picked this over' : 'He typed his own words instead of'}:\n${passed.map((o) => `- ${clip(o.text)}`).join('\n')}` : ''}
Under WHO HE'S BEING, name the one of these he is being in what he just said, going by what he said and not by what happened to him; none when he is only passing on a fact or asking for something:
${SELVES.map((s) => `- ${s.name}: ${s.is}`).join('\n')}${counts.length ? `\nSo far: ${counts.map((x) => `${x.s.name} ${x.n}`).join(', ')}.` : ''}
Under SIDED WITH and SHUT DOWN, the skills he just agreed with, and the ones he refused, mocked or told to stop; none if none.
Something must be different because he said this and not the others: a voice changes its mind, takes offence, wins, or lets something out. Put it early in THE EXCHANGE.${close.length ? `\nIF he is ${close.map((s) => s.name).join(' or ')} again now, that makes ${RECKONING} and this turn is THE RECKONING (unless THE TONE is quiet): THE EXCHANGE is the voices putting all of it to him, and WHAT WOULD HELP and THE TASK may name the one real thing in his life it has been leading to.` : ''}`;
}

// What the writer is told about them: what this one changes, who holds what against him, and
// the reckoning when it has come.
export function choicesForWriter(moves: Move[], offered: Option[], skills: Named[], speaking: string[]): string {
  const m = moves.at(-1);
  if (!m) return '';
  const passed = offered.filter((o) => clip(o.text) !== m.text && o.failedAt == null).slice(0, 4);
  const at = standing(moves);
  const nameOf = (id: string) => skills.find((s) => s.id === id)?.name ?? id;
  const felt = speaking
    .map((id) => ({ id, n: at.get(id) ?? 0 }))
    .filter((x) => Math.abs(x.n) >= 2)
    .map((x) => (x.n > 0 ? `${nameOf(x.id)}: he keeps taking its side. It is getting far too comfortable.` : `${nameOf(x.id)}: he keeps shutting it down. It is hurt, and holds something back.`));
  const r = reckoning(moves);
  const times = m.self ? timesAs(moves, m.self) : [];
  const head = r
    ? `THE RECKONING. He has been ${r.self.name} ${times.length} times, and it has added up:\n${r.times.map((x) => `- "${x.text}"`).join('\n')}\nThis is what those choices were for, and it is the scene, whatever the shape is. The voices put them to him, using his own words back at him, and each has drawn a different conclusion. Then it comes true: ${r.self.becomes} It changes what he is to them from now on. It is an event, never a diagnosis and never a lecture.`
    : m.self && times.length > 1
      ? `He has been ${m.self.name} before (${times.slice(0, -1).slice(-2).map((x) => `"${x.text}"`).join('; ')}). One voice has noticed, and says so in a few words, as gossip.`
      : '';
  return [
    `WHAT HIS CHOICE DOES. He said "${m.text}"${passed.length ? `, and not ${passed.map((o) => `"${clip(o.text)}"`).join(' or ')}` : ''}. It lands: one of the first two lines could only follow from that one, and something is different by the end because of it.`,
    head,
    felt.length ? `WHO HOLDS WHAT AGAINST HIM, shown in how they talk and never announced:\n${felt.map((x) => `- ${x}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

// The replies dealt for a turn: one said to a voice, one kept to himself, and two others.
export function dealReplies(seed: number, turnNo: number, quiet = false): ReplyKind[] {
  const by = (id: string) => REPLY_KINDS.find((k) => k.id === id)!;
  if (quiet) return ['answer', 'think', 'admit', 'silence'].map(by);
  const rest = REPLY_KINDS.filter((k) => !['answer', 'ask', 'think'].includes(k.id));
  const n = seed + turnNo;
  return [by(n % 2 ? 'ask' : 'answer'), by('think'), rest[(n * 2) % rest.length]!, rest[(n * 2 + 1) % rest.length]!];
}

const MENUS_SHOWN = 3;
export function repliesForWriter({ seed, turnNo, quiet, asked, tipped, bits }: { seed: number; turnNo: number; quiet: boolean; asked: boolean; tipped: boolean; bits: Record<string, string[]> }): string {
  const menus = bits[MENUS.id] ?? [];
  const shown = menus.length ? Array.from({ length: MENUS_SHOWN }, (_, i) => menus[(turnNo * MENUS_SHOWN + i) % menus.length]!) : [];
  return `HIS REPLIES (the "options"): five. They are him talking back to what was just said in this room, or thinking about it. They are NEVER errands: no sending, checking, fixing, writing, finding or finishing, nothing that reads like a to-do list or an instruction to a computer. Eight words is typical, none passes 16. Each has "as": "say" (spoken aloud), "think" (kept to himself, first person) or "act" (one small gesture where he sits). Leave the quote marks and brackets off; they're added.
This turn's:
${dealReplies(seed, turnNo, quiet).map((k, i) => `${i + 1}. "as":"${k.as}": ${k.how}`).join('\n')}
5. a skill check: ${CHECK_KINDS[(seed + turnNo) % CHECK_KINDS.length]}. It happens here, in his head, with them.
Each is a different person he could be, picked for a different reason, and each would send the next turn somewhere else. He should want two of them and be a little ashamed of one. Together they answer more than one voice.${tipped ? `\nTHE RECKONING changes them: 1 owns what he's become, out loud. 2 denies it, badly. And 5 becomes THE ACT: "red": true, the one real thing in his life all of this was leading to, the thing he has been circling in his own words, not a chore beside it. It is the only reply that leaves the room.` : asked ? '\nHe asked for something to be done, so one of them may be the next real step. Only one.' : ''}${shown.length ? `\nThe game doing it (the line, then what YOU could say):\n${shown.map((m) => `---\n${m}`).join('\n')}\n---` : ''}`;
}

// An errand, however it's put: a thing to do at a computer or out in his life.
const LEAD = /^\W*(?:(?:go on|right|ok(?:ay)?|fine|alright|now|just|first|then|and|go(?: and)?|bulk|quickly)\b[\s,.:-]*)*/i;
const ERRAND = /^(?:send|write|reply|text|message|e-?mail|dm|post|publish|check|read|open|run|re-?fetch|fetch|trace|find|search|look up|pull|build|fix|finish|ship|commit|push|deploy|update|schedule|book|draft|transcribe|scan|download|upload|install|review|test|delete|log)\b/i;
export const isErrand = (text: string): boolean => ERRAND.test(text.replace(LEAD, ''));

// The replies without the errands, but never fewer than three on the page.
export function withoutErrands<T extends { text: string }>(options: T[], allowed: number): T[] {
  let left = allowed, spare = Math.max(0, options.length - 3);
  return options.filter((o) => {
    if (!isErrand(o.text)) return true;
    if (left > 0) return left--, true;
    return spare > 0 ? (spare--, false) : true;
  });
}

// As the game shows them: what's said in quotes, a gesture in brackets, a thought bare.
export function asWritten(text: string, as: unknown): string {
  const bare = text.trim().replace(/^["“(]+|["”)]+$/g, '').trim();
  const how = String(as ?? '').toLowerCase() as Manner;
  return how === 'say' ? `"${bare}"` : how === 'act' ? `(${bare})` : how === 'think' ? bare : text.trim();
}
