// A small mastering chain for Pocket's lines, so a 100M CPU model sounds finished: rumble
// and hiss off, harsh esses tamed, a little body (180 Hz) and presence (3 kHz), gentle
// compression, up to 44.1 kHz stereo, then a real (convolution) reverb under the dry voice:
// a small warm room for the skills, a larger, darker space for the thoughts. Then the same
// loudness line to line. The settings are in constants.ts (FX_VERSION, SPACES, PRE).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRE, SPACES } from './constants.ts';
import { run } from './helpers.ts';
import type { SpaceName } from './types.ts';

export type Mastering = {
  // A WAV mastered to MP3 at out as it arrives, its sound handed on meanwhile (live.ts).
  master(wav: AsyncIterable<Uint8Array>, out: string, thought: boolean, heard: (pcm: Uint8Array) => void): Promise<void>;
};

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

  async function master(wav: AsyncIterable<Uint8Array>, out: string, thought: boolean, heard: (pcm: Uint8Array) => void): Promise<void> {
    const name: SpaceName = thought ? 'inner' : 'room';
    const sp = SPACES[name];
    const ir = await irOf(name);
    const graph = `[0:a]${PRE}[pre];[pre]asplit[d][w];[w]adelay=${sp.predelay}|${sp.predelay}[wd];[wd][1:a]afir=dry=10:wet=10[r];[d][r]amix=inputs=2:weights=1 ${sp.mix}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=44100,asplit[o][live]`;
    // Under another name until it's whole, so a line cut off is never taken for a finished one.
    const part = `${out}.part.mp3`;
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-ignore_length', '1', '-probesize', '4096', '-analyzeduration', '0', '-f', 'wav', '-i', 'pipe:0', '-i', ir, '-filter_complex', graph, '-map', '[live]', '-f', 's16le', '-flush_packets', '1', 'pipe:1', '-map', '[o]', '-codec:a', 'libmp3lame', '-q:a', '3', part], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let said = '';
    ff.stderr.on('data', (d: Buffer) => (said += d));
    ff.stdout.on('data', (d: Buffer) => heard(d));
    ff.stdin.on('error', () => {}); // it stopped early: its exit says why
    const ended = new Promise<void>((ok, no) => {
      ff.once('error', no);
      ff.once('close', (code) => (code === 0 ? ok() : no(new Error(`ffmpeg: ${said.trim().split('\n').at(-1) || `exit ${code}`}`))));
    });
    ended.catch(() => {}); // it's awaited below, unless the voice breaks off first
    try {
      for await (const chunk of wav) if (!ff.stdin.write(chunk)) await Promise.race([new Promise((ok) => ff.stdin.once('drain', ok)), ended]);
      ff.stdin.end();
      await ended;
      renameSync(part, out);
    } catch (e) {
      ff.kill();
      await ended.catch(() => {});
      rmSync(part, { force: true });
      throw e;
    }
  }

  return { master };
}
