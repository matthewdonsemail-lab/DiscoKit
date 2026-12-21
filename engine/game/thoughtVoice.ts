// Whose voice a thought speaks in, and the recordings it's cloned from.
import { localEnv } from '../utils/env.ts';
import { THOUGHT_VOICES } from '../constants/voices.ts';
import type { GameContext } from './context.ts';
import type { Thought, VoiceRef } from '../types/index.ts';

// A thought with recordings of its own in the game.
export const voicedThought = (t: Thought | undefined): boolean => (t?.lines ?? []).some((l) => l.clip);

// A thought's voice: the clips of its lines in the game (the talk that leads to it, from
// Scribe), the character who speaks most of them first, so it clones one clear voice. With
// none, every thought's lines.
export function thoughtRefs(ctx: GameContext, t: Thought): VoiceRef[] {
  const own = (t?.lines ?? []).filter((l): l is typeof l & { clip: string } => !!l.clip);
  if (!own.length) return ctx.init().thoughts.flatMap((x) => x.lines ?? []).filter((l): l is typeof l & { clip: string } => !!l.clip).map((l) => ({ clip: l.clip, text: l.text }));
  const count = new Map<string, number>();
  for (const l of own) count.set(l.who, (count.get(l.who) ?? 0) + 1);
  const main = [...count].sort((a, b) => b[1] - a[1])[0][0];
  return [...own.filter((l) => l.who === main), ...own.filter((l) => l.who !== main)].map((l) => ({ clip: l.clip, text: l.text }));
}

// Whose voice a thought speaks in: one already cloned, the skills that voice it in the game
// first (most lines first). Only with no voice cloned at all does it get its own.
export function thoughtVoice(ctx: GameContext, t: Thought): string {
  // With Pocket there's no limit on voices: a thought with recordings speaks in its own.
  if ((localEnv(ctx.repo, 'LIFE_TTS') ?? process.env.LIFE_TTS ?? 'pocket').toLowerCase() === 'pocket' && voicedThought(t)) return t.name;
  const count = new Map<string, number>();
  for (const l of t.lines ?? []) count.set(l.who, (count.get(l.who) ?? 0) + 1);
  const names = ctx.init().skills.map((s) => s.name);
  const prefer = [...count].sort((a, b) => b[1] - a[1]).map(([who]) => names.find((n) => n.toLowerCase() === String(who).toLowerCase())).filter((n): n is string => !!n);
  // The voices you picked for thoughts first, each thought on its own one of them when
  // several are cloned; then the skills that voice it in the game; then any skill's.
  const picked = THOUGHT_VOICES.filter((n) => ctx.voice.lend([n], [n]));
  const own = picked.length ? [picked[[...t.id].reduce((h, c) => h + c.charCodeAt(0), 0) % picked.length]] : [];
  return ctx.voice.lend([...own, ...prefer], [...names, ...THOUGHT_VOICES]) ?? names[0];
}
