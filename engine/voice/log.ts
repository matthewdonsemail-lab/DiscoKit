// The voice's problems: to the console and appended to data/voice/voice.log.
import { appendFileSync } from 'node:fs';
import type { VoiceLog } from './types.ts';

export function createVoiceLog(logFile: string): VoiceLog {
  return (msg) => {
    console.warn(`[voice] ${msg}`);
    try { appendFileSync(logFile, `${new Date().toISOString()} ${msg}\n`); } catch {}
  };
}
