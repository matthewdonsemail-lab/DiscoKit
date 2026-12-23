// The events a turn streams to the page, one JSON per line.
import type { Check, ContextInfo, Gain, Option, PlanSpeaker, TimingStep, VoiceLine } from './thread.ts';
import type { SpeakerClass } from './skills.ts';

export interface RankedSpeaker {
  id: string;
  name: string;
  cls?: SpeakerClass;
  score?: number;
  thoughtId?: string;
  held?: boolean;
}

export type TurnEvent =
  | { type: 'check'; check: Check }
  | { type: 'thinking'; stage: 'waiting'; ms: number }
  | { type: 'thinking'; stage: 'ranked'; ranking: RankedSpeaker[]; speakers: RankedSpeaker[]; thoughts: RankedSpeaker[] }
  | { type: 'thinking'; stage: 'remembered'; count: number }
  | { type: 'thinking'; stage: 'planning' | 'writing' }
  | { type: 'tool'; stage: 'call'; id: string; name: string | undefined; args: Record<string, unknown>; what: string; doing: string; who?: PlanSpeaker }
  | { type: 'tool'; stage: 'result'; id: string; name: string | undefined; result: string; size: number; who?: PlanSpeaker }
  // What a voice made while the others talked, for his page (game/turn/room.ts). A tool event
  // with a who is that voice's own.
  | { type: 'work'; text: string; who: PlanSpeaker }
  | { type: 'plan'; text: string; who: PlanSpeaker[] }
  // Facts and his positions this turn settled, written into the thread's ledger (prompt/settled.ts).
  | { type: 'remembered'; items: string[] }
  | { type: 'voice'; voice: VoiceLine }
  | { type: 'audio'; index: number; url: string | null; error?: string }
  | { type: 'options'; options: Option[] }
  | { type: 'context'; context: ContextInfo }
  | { type: 'thought'; stage: 'internalized' | 'gained'; thought: { id: string; name: string; text?: string; effects: (string | undefined)[] } }
  | { type: 'timing'; total: number; steps: TimingStep[] }
  // A task for the journal (game/journal.ts).
  | { type: 'task'; title: string }
  | { type: 'gain'; gain: Gain }
  | { type: 'opened' }
  | { type: 'error'; error: string };

export type Emit = (event: TurnEvent) => void;
