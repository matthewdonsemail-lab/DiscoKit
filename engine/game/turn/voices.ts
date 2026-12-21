// The reply's lines become voices: shown on the page, saved to the thread, and spoken in the
// game's own voices (each skill's closest original lines lend their clips), the audio
// following each line down the stream once it's ready.
import { ATTR_CLASS } from '../../constants/checks.ts';
import { NEVER_SAY } from '../../constants/patterns.ts';
import { THOUGHT_DELIVERY } from '../../constants/voices.ts';
import { unbracket, words } from '../../utils/text.ts';
import { addTurn } from '../store/index.ts';
import { thoughtRefs, thoughtVoice } from '../thoughtVoice.ts';
import { passiveLabel, type Passive } from '../checks.ts';
import type { ReplyLine } from '../../subq/index.ts';
import type { TurnDeps } from './deps.ts';
import type { Check, Emit, SpeakerClass, Thought, TimingStep, VoiceLine, VoiceRef } from '../../types/index.ts';

export interface VoicesInput {
  lines: ReplyLine[];
  threadId: number;
  seq: number;
  thinking: Thought | null;
  passives: Map<string, Passive>;
  check: Check | null;
  // Only a streamed turn has somewhere to send its audio.
  streamed: boolean;
  emit: Emit;
  timing: TimingStep[];
  // When the lines came back from SubQ, for each voice's readiness.
  wroteAt: number;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function speakLines({ ctx, me }: TurnDeps, { lines, threadId, thinking, passives, check, streamed, emit, timing, wroteAt, seq }: VoicesInput): { voices: VoiceLine[]; spoken: Promise<void>[]; seq: number } {
  const { skills, db, cast } = ctx.init();
  const { voice } = ctx;
  const voices: VoiceLine[] = [];
  const spoken: Promise<void>[] = [];
  // Each voice: when it was ready, counted from when the lines came back from SubQ.
  let voiceNo = 0;
  const voiced = (who: string, url: string, id: string | null = null, cls: SpeakerClass | null = null) => {
    const t = voice.timesOf(url);
    timing.push({ ...(id ? { who: { id, name: who, cls: cls ?? undefined } } : {}), label: `Voice ${++voiceNo}: ${who}`, ms: Date.now() - wroteAt, detail: t ? `waited ${(t.waited / 1000).toFixed(1)}s behind the lines before it, Pocket ${(t.speak / 1000).toFixed(1)}s, converting ${(t.convert / 1000).toFixed(1)}s` : 'already made (cached)', voice: true });
  };
  // Speaks a line, then sends its audio and keeps it with the line, to play again.
  const say = (name: string, who: string, tagged: string, refs: VoiceRef[], how: string | null, row: number, id: string, cls: SpeakerClass) => {
    const index = voices.length - 1;
    if (!streamed) return;
    spoken.push(
      voice
        .speak(who, tagged, refs, how)
        .then((url) => {
          voiced(name, url, id, cls);
          emit({ type: 'audio', index, url });
          try {
            db.prepare('update turns set audio = ? where id = ?').run(url, row);
          } catch (e) {
            voice.log(`saving ${name}'s audio: ${message(e)}`);
          }
        })
        .catch((e: unknown) => {
          voice.log(`${name}: ${message(e)}`);
          emit({ type: 'audio', index, url: null, error: message(e) });
        }),
    );
  };

  for (const l of lines) {
    const skill = skills.find((s) => s.name.toLowerCase() === String(l.skill ?? '').toLowerCase());
    // The line as written carries its delivery in [brackets]; those are spoken, never shown.
    const tagged = String(l.text ?? '').replace(/^["“]|["”]$/g, '').trim();
    const shown = unbracket(tagged);
    if (!shown || NEVER_SAY.test(shown)) continue;
    // A thought from the cabinet: its own voice, from its lines in the game.
    if (!skill && thinking && String(l.skill ?? '').toLowerCase() === thinking.name.toLowerCase()) {
      const v: VoiceLine = { skill: thinking.name, id: `thought:${thinking.id}`, attribute: 'Thought', cls: 'thought', portrait: null, check: 'Thought', text: shown };
      voices.push(v);
      const row = addTurn(db, threadId, seq++, { who: v.skill, id: v.id, cls: v.cls, check: v.check, text: v.text });
      emit({ type: 'voice', voice: v });
      say(thinking.name, thoughtVoice(ctx, thinking), tagged, thoughtRefs(ctx, thinking), THOUGHT_DELIVERY, row, v.id, 'thought');
      continue;
    }
    if (!skill) continue;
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
    // Spoken in the game's own voice: this skill's closest original lines lend their clips.
    const own = cast.get(skill.id)!;
    const scores = own.score(words(v.text));
    const refs = own.lines
      .map((ln, i) => ({ ...ln, s: scores[i] }))
      .filter((ln): ln is typeof ln & { clip: string } => !!ln.clip)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((ln) => ({ clip: ln.clip, text: ln.text }));
    say(skill.name, skill.name, tagged, refs, null, row, skill.id, cls);
  }
  return { voices, spoken, seq };
}
