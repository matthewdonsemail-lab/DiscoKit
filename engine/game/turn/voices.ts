// The reply's lines become voices, one at a time as they're written: shown on the page, saved
// to the thread, and spoken in the game's own voices (each skill's closest original lines lend
// their clips), the audio following each line down the stream once it's ready.
import { ATTR_CLASS } from '../../constants/checks.ts';
import { NEVER_SAY } from '../../constants/patterns.ts';
import { THOUGHT_DELIVERY } from '../../constants/voices.ts';
import { unbracket, words } from '../../utils/text.ts';
import { addTurn } from '../store/index.ts';
import { thoughtRefs, thoughtVoice } from '../thoughtVoice.ts';
import { passiveLabel, type Passive } from '../checks.ts';
import { repeats } from '../../prompt/repeat.ts';
import { appendTranscript } from './transcript.ts';
import type { ReplyLine } from '../../subq/index.ts';
import type { TurnDeps } from './deps.ts';
import type { CastEntry, Check, Emit, SpeakerClass, Thought, TimingStep, VoiceLine, VoiceRef } from '../../types/index.ts';

export interface VoicesInput {
  threadId: number;
  seq: number;
  // Which exchange in the dialogue this is, kept with each line in the transcript.
  turn: number;
  thinking: Thought | null;
  passives: Map<string, Passive>;
  check: Check | null;
  // Only a streamed turn has somewhere to send its audio.
  streamed: boolean;
  emit: Emit;
  timing: TimingStep[];
  // Takes out what's never said to him (prompt/now.ts); '' drops the line.
  tidy?: (text: string) => string;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface Speaker {
  // He said something himself while they were at it: a line of the thread, like theirs.
  heard: (text: string) => void;
  say: (line: ReplyLine) => void;
  // He heard only the first so many: the rest were never said. Off the thread, and no longer
  // being made into sound, so what's said to him next doesn't wait behind them.
  unsay: (heard: number) => void;
  unsaid: Set<number>; // which of the voices
  voices: VoiceLine[];
  spoken: Promise<void>[];
  seq: (from?: number) => number; // from: go on from there, if that's further
}

// A skill's closest original lines, whose clips a new line of its own is spoken with.
export function clipsFor(own: CastEntry, text: string): VoiceRef[] {
  const scores = own.score(words(text));
  return own.lines
    .map((ln, i) => ({ ...ln, s: scores[i] }))
    .filter((ln): ln is typeof ln & { clip: string } => !!ln.clip)
    .sort((a, b) => b.s - a.s)
    .slice(0, 12)
    .map((ln) => ({ clip: ln.clip, text: ln.text }));
}

export function createSpeaker({ ctx, me }: TurnDeps, { threadId, turn, thinking, passives, check, streamed, emit, timing, seq, tidy = (t) => t }: VoicesInput): Speaker {
  const { skills, db, cast } = ctx.init();
  const { voice } = ctx;
  const voices: VoiceLine[] = [];
  const spoken: Promise<void>[] = [];
  const rows: number[] = []; // each line's, in the thread
  const unsaid = new Set<number>();
  // Each voice: when it was ready, counted from when the first line was written.
  let wroteAt = 0;
  let voiceNo = 0;
  const voiced = (who: string, url: string, id: string | null = null, cls: SpeakerClass | null = null) => {
    const t = voice.timesOf(url);
    timing.push({ ...(id ? { who: { id, name: who, cls: cls ?? undefined } } : {}), label: `Voice ${++voiceNo}: ${who}`, ms: Date.now() - wroteAt, detail: t ? `waited ${(t.waited / 1000).toFixed(1)}s behind the lines before it, ${t.load > 500 ? `${(t.load / 1000).toFixed(1)}s for the voice model to load, ` : ''}first sound after ${(t.first / 1000).toFixed(1)}s, all of it spoken in ${(t.speak / 1000).toFixed(1)}s, finished off in ${(t.convert / 1000).toFixed(1)}s` : 'already made (cached)', voice: true });
  };
  // Speaks a line, then sends its audio and keeps it with the line, to play again.
  const speak = (name: string, who: string, tagged: string, refs: VoiceRef[], how: string | null, row: number, id: string, cls: SpeakerClass) => {
    const index = voices.length - 1;
    if (!streamed) return;
    // The page has it as soon as there's something to play, and the rest as it's made.
    let sent = false;
    const send = (url: string) => { if (!sent) emit({ type: 'audio', index, url }); sent = true; };
    spoken.push(
      voice
        .speak(who, tagged, refs, how, send, () => !unsaid.has(index))
        .then((url) => {
          if (unsaid.has(index)) return; // its place in the thread may be another line's by now
          voiced(name, url, id, cls);
          send(url);
          try {
            db.prepare('update turns set audio = ? where id = ?').run(url, row);
          } catch (e) {
            voice.log(`saving ${name}'s audio: ${message(e)}`);
          }
        })
        .catch((e: unknown) => {
          if (unsaid.has(index)) return;
          voice.log(`${name}: ${message(e)}`);
          if (!sent) emit({ type: 'audio', index, url: null, error: message(e) });
        }),
    );
  };

  // Every line goes into the dialogue's transcript as it's made (transcript.ts), with what it
  // said again from the lines before it -- the repeat check, kept rather than the line dropped.
  const record = (v: VoiceLine, row: number): void => {
    rows.push(row);
    const again = repeats(v.text, voices.filter((o, i) => o !== v && !unsaid.has(i)).map((o) => o.text));
    if (again.length) voice.log(`${v.skill} says again "${again[0].phrase}" -- before: ${again[0].said.slice(0, 70)}`);
    if (!appendTranscript(ctx.repo, { at: new Date().toISOString(), thread: threadId, turn, seq: row, who: v.skill, id: v.id, check: v.check, text: v.text, ...(again.length ? { repeats: again.map((r) => r.phrase) } : {}) })) {
      voice.log(`transcript: could not write ${v.skill}'s line`);
    }
  };

  const say = (l: ReplyLine): void => {
    wroteAt ||= Date.now();
    const skill = skills.find((s) => s.name.toLowerCase() === String(l.skill ?? '').toLowerCase());
    // The line as written carries its delivery in [brackets]; those are spoken, never shown.
    const tagged = tidy(String(l.text ?? '').replace(/^["“]|["”]$/g, '').trim());
    const shown = unbracket(tagged);
    if (!shown || NEVER_SAY.test(shown)) return;
    // A thought from the cabinet: its own voice, from its lines in the game.
    if (!skill && thinking && String(l.skill ?? '').toLowerCase() === thinking.name.toLowerCase()) {
      const v: VoiceLine = { skill: thinking.name, id: `thought:${thinking.id}`, attribute: 'Thought', cls: 'thought', portrait: null, check: 'Thought', text: shown };
      voices.push(v);
      const row = addTurn(db, threadId, seq++, { who: v.skill, id: v.id, cls: v.cls, check: v.check, text: v.text });
      emit({ type: 'voice', voice: v });
      record(v, row);
      speak(thinking.name, thoughtVoice(ctx, thinking), tagged, thoughtRefs(ctx, thinking), THOUGHT_DELIVERY, row, v.id, 'thought');
      return;
    }
    if (!skill) return;
    const cls = ATTR_CLASS[skill.attribute];
    const v: VoiceLine = {
      skill: skill.name,
      id: skill.id,
      attribute: skill.attribute,
      cls,
      portrait: `skills/${skill.portrait}`,
      check: passives.get(skill.id)?.label ?? (check && skill.id === check.id ? `${check.difficulty}: ${check.success ? 'Success' : 'Failure'}` : `${passiveLabel(me.levelOf(skill.id))}: Success`),
      text: shown,
    };
    voices.push(v);
    const row = addTurn(db, threadId, seq++, { who: v.skill, id: v.id, cls: v.cls, check: v.check, text: v.text });
    emit({ type: 'voice', voice: v });
    record(v, row);
    // Spoken in the game's own voice: this skill's closest original lines lend their clips.
    speak(skill.name, skill.name, tagged, clipsFor(cast.get(skill.id)!, v.text), null, row, skill.id, cls);
  };
  const heard = (text: string) => void addTurn(db, threadId, seq++, { who: 'You', text });
  const unsay = (n: number): void => {
    const now = rows.flatMap((row, i) => (i >= n && !unsaid.has(i) ? [{ row, i }] : []));
    if (!now.length) return;
    for (const { row, i } of now) {
      unsaid.add(i);
      db.prepare('delete from turns where id = ? and threadId = ?').run(row, threadId);
    }
    appendTranscript(ctx.repo, { at: new Date().toISOString(), thread: threadId, turn, seq, who: '', id: null, check: null, text: '', unsaid: now.map((r) => r.row) });
  };
  return { say, heard, unsay, unsaid, voices, spoken, seq: (from = 0) => (seq = Math.max(seq, from)) };
}
