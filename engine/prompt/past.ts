// The past, readable: what a voice has behind it when it speaks, taken from the dialogue's
// transcript (game/turn/transcript.ts) -- its own last lines, the round so far, and the recent
// history -- each one with its date. The present tense is the rule; this is what it may reach
// back into, and a reach has to say where it came from.
import type { TranscriptEntry } from '../game/turn/transcript.ts';

export interface VoicePast {
  who: string;
  own: string[]; // this voice's last lines, before this round
  round: string[]; // what the others have said in this round already
  past: string[]; // the dialogue's recent history, everyone's
}

const day = (at: string) => String(at).slice(0, 10);
const line = (e: TranscriptEntry) => `${e.who} (${day(e.at)}): ${e.text.replace(/\s+/g, ' ')}`;

// One per voice speaking, in the order they speak.
export function voicePast(entries: TranscriptEntry[], names: string[], turn: number, { own = 3, past = 8 } = {}): VoicePast[] {
  const before = entries.filter((e) => e.turn !== turn);
  const round = entries.filter((e) => e.turn === turn);
  return names.map((who) => ({
    who,
    own: before.filter((e) => e.who === who).slice(-own).map(line),
    round: round.filter((e) => e.who !== who).map(line),
    past: before.slice(-past).map(line),
  }));
}

// The block for the writing pass. Empty when nothing has been said yet.
export function pastForPrompt(pasts: VoicePast[]): string {
  const shown = pasts.filter((p) => p.own.length || p.round.length || p.past.length);
  if (!shown.length) return '';
  return `THE PAST, AND HOW TO REACH IT. Each line is said in the PRESENT TENSE, about now: what is, what he wants, what this is. You may reach back -- a date, a name, an exact earlier quote -- but say where it came from, and a claim with no date in this record is not allowed. This is the record, not a summary of it:
${shown
  .map((p) => {
    const parts = [
      p.round.length ? `  in this round already: ${p.round.join(' | ')}` : '',
      p.own.length ? `  ${p.who} said before: ${p.own.join(' | ')}` : '',
      p.past.length ? `  lately in this dialogue: ${p.past.join(' | ')}` : '',
    ].filter(Boolean);
    return `${p.who}:\n${parts.join('\n')}`;
  })
  .join('\n')}`;
}
