// Live dictation from the mic, with Parakeet on this computer (/api/dictate). The mic is
// read at 16 kHz; while you talk, what's been said so far is sent again every 0.6 s and the
// words come back into the box as they're heard. Every 12 s or so that stretch is locked in
// and a new one starts, so each send stays small. Stop, and the last of it is heard once more.

export type DictationState = 'starting' | 'listening' | 'finishing' | 'error';

export type Dictation = { stop(): Promise<string> };

const RATE = 16000;
const EVERY = 600; // ms between sends while you talk
const STRETCH = 12 * RATE; // samples before a stretch is locked in

const WORKLET = `registerProcessor('dk-mic', class extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
});`;

async function heard(audio: Float32Array): Promise<string | null> {
  const r = await fetch('/api/dictate', { method: 'POST', body: audio.buffer as ArrayBuffer, headers: { 'Content-Type': 'application/octet-stream' } });
  if (r.status === 503) return null; // still starting
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `dictation ${r.status}`);
  return String((await r.json()).text ?? '');
}

const join = (a: string, b: string) => [a, b].filter((x) => x.trim()).join(' ').replace(/\s+/g, ' ').trim();

export async function startDictation(onText: (text: string) => void, onState: (s: DictationState, why?: string) => void): Promise<Dictation> {
  onState('starting');
  // Parakeet starts if it isn't running; the mic opens meanwhile, so nothing said is lost.
  let ready = false;
  const warm = async () => {
    for (let i = 0; i < 150 && !ready; i++) {
      ready = await fetch('/api/dictate', { cache: 'no-store' }).then((r) => r.json()).then((j) => !!j.ready).catch(() => false);
      if (!ready) await new Promise((ok) => setTimeout(ok, 2000));
    }
  };
  void warm();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext({ sampleRate: RATE });
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })));
  const node = new AudioWorkletNode(ctx, 'dk-mic');
  const source = ctx.createMediaStreamSource(stream);
  source.connect(node);

  // Everything heard, in order; where the stretch being heard now begins; what's locked in.
  const chunks: Float32Array[] = [];
  let total = 0;
  let from = 0;
  let locked = '';
  let partial = '';
  let busy: Promise<void> | null = null;
  node.port.onmessage = (e) => {
    chunks.push(e.data as Float32Array);
    total += (e.data as Float32Array).length;
  };
  const slice = (a: number, b: number) => {
    const out = new Float32Array(b - a);
    let at = 0;
    let pos = 0;
    for (const c of chunks) {
      const end = pos + c.length;
      if (end > a && pos < b) {
        const s = Math.max(a, pos) - pos;
        const t = Math.min(b, end) - pos;
        out.set(c.subarray(s, t), at);
        at += t - s;
      }
      pos = end;
    }
    return out;
  };
  let sentTo = 0;
  const send = async () => {
    const to = total;
    if (to - sentTo < RATE / 4 && to - from < STRETCH) return;
    sentTo = to;
    const text = await heard(slice(from, to));
    if (text == null) return;
    partial = text;
    if (to - from >= STRETCH) {
      locked = join(locked, partial);
      partial = '';
      from = to;
    }
    onText(join(locked, partial));
  };
  let stopped = false;
  let shown = false;
  const loop = setInterval(() => {
    if (stopped || !ready || busy) return;
    if (!shown) { shown = true; onState('listening'); }
    busy = send().catch((err: unknown) => onState('error', (err as Error).message)).finally(() => (busy = null));
  }, EVERY);

  return {
    async stop() {
      stopped = true;
      clearInterval(loop);
      onState('finishing');
      stream.getTracks().forEach((t) => t.stop());
      source.disconnect();
      node.disconnect();
      await busy;
      // The last of it, heard once more in full.
      if (ready && total > from) {
        sentTo = 0;
        const text = await heard(slice(from, total)).catch(() => null);
        if (text != null) partial = text;
      }
      void ctx.close();
      const all = join(locked, partial);
      onText(all);
      return all;
    },
  };
}
