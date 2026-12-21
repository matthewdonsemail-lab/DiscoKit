// A small mastering chain for Pocket's lines, so a 100M CPU model sounds finished: rumble
// and hiss off, harsh esses tamed, a little body (180 Hz) and presence (3 kHz), gentle
// compression, up to 44.1 kHz stereo, then a real (convolution) reverb under the dry voice:
// a small warm room for the skills, a larger, darker space for the thoughts. Then the same
// loudness line to line. The settings are in constants.ts (FX_VERSION, SPACES, PRE).
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRE, SPACES } from './constants.ts';
import { run } from './helpers.ts';
import type { SpaceName } from './types.ts';

export type Mastering = { master(wav: string, out: string, thought: boolean): Promise<void> };

export function createMastering(irDir: string): Mastering {
  // A stereo impulse response: two decaying pink noises, filtered, made once.
  async function irOf(name: SpaceName): Promise<string> {
    const sp = SPACES[name];
    const file = resolve(irDir, `${name}-${sp.seconds}-${sp.decay}-${sp.top}.wav`); // a new shape, a new file
    if (existsSync(file)) return file;
    mkdirSync(irDir, { recursive: true });
    const env = `val(0)*exp(-${sp.decay}*t)*(1-exp(-400*t))|val(1)*exp(-${sp.decay}*t)*(1-exp(-400*t))`;
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `anoisesrc=d=${sp.seconds}:c=pink:r=44100:a=0.6:seed=11`, '-f', 'lavfi', '-i', `anoisesrc=d=${sp.seconds}:c=pink:r=44100:a=0.6:seed=29`, '-filter_complex', `[0:a][1:a]amerge=inputs=2,aeval='${env}':c=stereo,highpass=f=180,lowpass=f=${sp.top}[out]`, '-map', '[out]', file]);
    return file;
  }

  // A raw Pocket WAV mastered to MP3 at out.
  async function master(wav: string, out: string, thought: boolean): Promise<void> {
    const name: SpaceName = thought ? 'inner' : 'room';
    const sp = SPACES[name];
    const ir = await irOf(name);
    const graph = `[0:a]${PRE}[pre];[pre]asplit[d][w];[w]adelay=${sp.predelay}|${sp.predelay}[wd];[wd][1:a]afir=dry=10:wet=10[r];[d][r]amix=inputs=2:weights=1 ${sp.mix}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=9[o]`;
    await run('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-i', ir, '-filter_complex', graph, '-map', '[o]', '-ar', '44100', '-codec:a', 'libmp3lame', '-q:a', '3', out]);
  }

  return { master };
}
