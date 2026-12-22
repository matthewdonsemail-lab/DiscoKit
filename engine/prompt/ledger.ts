// The ledger: a thread's reference scenes from the game, and the beats the story has hit in
// each. A scene matched once stays in the thread's context, its whole conversation with every
// conversation it leads to, so the story keeps following it turn after turn: the plan says
// which scene this turn follows and the beat it hits, and the next turn picks up from there.
// Pure: on a computer and in a browser.
import type { Scene } from './scenes.ts';

export interface LedgerBeat {
  turn: number; // the player's turn in the thread, from 1
  note: string;
}

export interface LedgerEntry {
  conv: number;
  title: string;
  situation: string;
  first: number; // the turn it came in
  last: number; // the turn it was last matched or followed
  beats: LedgerBeat[];
}

// The scene the ledger brings back each turn: the one followed most recently (more of them
// drowned out what was happening now). One that has
// given its beats is done with: following it further only repeats it.
export const LEDGER_BACK = 1;
export const LEDGER_BEATS = 3;

export const ledgerActive = (ledger: LedgerEntry[], n = LEDGER_BACK): LedgerEntry[] => ledger.filter((e) => e.beats.length < LEDGER_BEATS).sort((a, b) => b.last - a.last).slice(0, n);

// What the thinking pass is told: the reference scenes so far, and the beats hit in each.
export function ledgerForPlan(ledger: LedgerEntry[]): string {
  const active = ledgerActive(ledger);
  if (!active.length) return '';
  const one = (e: LedgerEntry) =>
    `- ${e.title}${e.situation ? ` (${e.situation})` : ''}\n${e.beats.length ? e.beats.map((b) => `    turn ${b.turn}: ${b.note}`).join('\n') : '    no beat hit yet'}`;
  return `THE STORY'S REFERENCE SCENES SO FAR (scenes from the game this thread has been following; the writer has their whole conversations):\n${active.map(one).join('\n')}\nUnder THE BEAT, name the reference scene this turn follows (its title), the beat it hits now, and what comes next in it, so the story moves forward through it instead of starting over.`;
}

// The scenes the writer gets: this turn's matches, then the ledger's that weren't matched.
export function scenesWithLedger(matched: Scene[], ledger: LedgerEntry[]): Scene[] {
  const have = new Set(matched.map((s) => s.conv));
  return [...matched, ...ledgerActive(ledger).filter((e) => !have.has(e.conv)).map((e) => ({ conv: e.conv, title: e.title, situation: e.situation, lines: [] }))];
}

// After the plan: the matches come in, and the beat goes to the scene it followed (named
// under THE BEAT), or to the closest match.
export function updateLedger(ledger: LedgerEntry[], matched: Scene[], beat: string, turn: number): LedgerEntry[] {
  const out = ledger.map((e) => ({ ...e, beats: [...e.beats] }));
  for (const s of matched) {
    const e = out.find((x) => x.conv === s.conv);
    if (e) e.last = turn;
    else out.push({ conv: s.conv, title: s.title, situation: s.situation, first: turn, last: turn, beats: [] });
  }
  const note = beat.replace(/\s+/g, ' ').trim();
  if (note) {
    const lower = note.toLowerCase();
    const followed = out.find((e) => lower.includes(e.title.toLowerCase())) ?? out.find((e) => e.conv === matched[0]?.conv);
    if (followed) {
      followed.beats.push({ turn, note: note.slice(0, 400) });
      followed.last = turn;
    }
  }
  return out;
}

// What the ledger records for a turn: the beat the plan named, or, the first time, what the
// story opened on.
export const beatOf = (beat: string, opened: string): string => beat.trim() || (opened.trim() ? `opened on: ${opened.trim()}` : '');

// The scenes as the turn's thinking shows them: each with how much of the game went to the
// writer (its whole conversation and the ones it leads to), and the beats hit in it.
export function scenesShown(scenes: Scene[], full: (string | null)[], ledger: LedgerEntry[], outline: (s: Scene) => string): string {
  const total = full.reduce((n, t) => n + (t?.length ?? 0), 0);
  const one = (s: Scene, i: number) => {
    const t = full[i];
    const sent = t ? `${Math.round(t.length / 4).toLocaleString()} tokens, ${t.split('\n').filter((l) => /^\[\d+\]/.test(l)).length} lines, ${1 + linkedConvs(t, s.conv).length === 1 ? 'one conversation' : `${1 + linkedConvs(t, s.conv).length} conversations`}` : 'given with an earlier scene';
    const e = ledger.find((y) => y.conv === s.conv);
    return `- ${s.title}${s.situation ? `: ${s.situation}` : ''} [sent whole: ${sent}]${s.lines.length ? ` (matched at: ${outline(s)})` : ' (from the ledger)'}${e?.beats.length ? ` · beats: ${e.beats.map((b) => `turn ${b.turn}: ${b.note}`).join('; ')}` : ''}`;
  };
  return `SCENES FROM THE GAME: the writer got all of each, ${Math.round(total / 4).toLocaleString()} tokens of the game's dialogue\n${scenes.map(one).join('\n')}`;
}

// The conversations a conversation leads to (its "conversation N [id]" links).
export const linkedConvs = (text: string, self: number): number[] => [...new Set([...text.matchAll(/conversation (\d+) \[/g)].map((m) => Number(m[1])))].filter((c) => c !== self);

// Each scene's whole conversation and every conversation it leads to, one jump, each
// conversation given once across all the scenes. get: a conversation's raw text. room: the
// characters there's room for; the scenes themselves come first, the closest one cut to fit if
// it must be, then what they lead to while any is left.
export async function fullScenes(scenes: Scene[], get: (conv: number) => string | null | Promise<string | null>, room = Infinity): Promise<(string | null)[]> {
  const given = new Set<number>();
  const mains: (string | null)[] = [];
  for (const s of scenes) {
    const main = given.has(s.conv) ? null : await get(s.conv);
    given.add(s.conv);
    const fits = main && (main.length <= room ? main : mains.some(Boolean) ? null : main.slice(0, room));
    if (fits) room -= fits.length;
    mains.push(fits || null);
  }
  const out: (string | null)[] = [];
  for (const [i, s] of scenes.entries()) {
    const main = mains[i];
    if (!main) { out.push(null); continue; }
    const parts = [main];
    for (const c of linkedConvs(main, s.conv)) {
      if (given.has(c) || room <= 0) continue;
      given.add(c);
      const t = await get(c);
      if (!t || t.length > room) continue;
      room -= t.length;
      parts.push(`(LEADS ON TO)\n${t}`);
    }
    out.push(parts.join('\n\n'));
  }
  return out;
}
