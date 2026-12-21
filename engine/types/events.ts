// The events a turn streams to the page, one JSON per line.
import type { Check, ContextInfo, Option, PlanSpeaker, TimingStep, VoiceLine } from './thread.ts';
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
  | { type: 'thinking'; stage: 'compacting' | 'planning' | 'writing' }
  | { type: 'tool'; stage: 'call'; id: string; name: string | undefined; args: Record<string, unknown>; what: string; doing: string }
  | { type: 'tool'; stage: 'result'; id: string; name: string | undefined; result: string; size: number }
  | { type: 'plan'; text: string; who: PlanSpeaker[] }
  // Facts and his positions this turn settled, written into the thread's ledger (prompt/settled.ts).
  | { type: 'remembered'; items: string[] }
  | { type: 'voice'; voice: VoiceLine }
  | { type: 'audio'; index: number; url: string | null; error?: string }
  | { type: 'options'; options: Option[] }
  | { type: 'context'; context: ContextInfo }
  | { type: 'thought'; stage: 'internalized' | 'gained'; thought: { id: string; name: string; text?: string; effects: (string | undefined)[] } }
  | { type: 'timing'; total: number; steps: TimingStep[] }
  | { type: 'opened' }
  | { type: 'error'; error: string };

export type Emit = (event: TurnEvent) => void;
