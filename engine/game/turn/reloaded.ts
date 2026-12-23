// The first thing said after DiscoKit has restarted on its own change: the line the writer left
// for it (engine/reload), said by the voice it chose, saved and spoken like any other. It was
// written before the restart, so nothing is asked of SubQ. Your options come back as they were.
import { takeLine } from '../../reload/index.ts';
import { withoutNags } from '../../prompt/index.ts';
import { createSpeaker } from './voices.ts';
import type { TurnDeps } from './deps.ts';
import type { Emit, Thread } from '../../types/index.ts';

export async function sayReloaded(deps: TurnDeps, thread: Thread, id: string, emit: Emit): Promise<void> {
  const left = thread.turns.length ? takeLine(deps.ctx.repo, id) : null; // a new thread opens itself
  let spoken: Promise<void>[] = [];
  if (left) {
    const turn = thread.turns.filter((t) => t.who === 'You').length;
    const speaker = createSpeaker(deps, { threadId: thread.id, seq: thread.turns.length, turn, thinking: null, passives: new Map(), check: null, streamed: true, emit, timing: [], tidy: withoutNags });
    speaker.say({ skill: left.voice, text: left.line });
    spoken = speaker.spoken;
  }
  emit({ type: 'options', options: thread.options });
  await Promise.all(spoken);
}
