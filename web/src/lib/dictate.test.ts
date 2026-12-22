// Dictation's pacing (plans/web/lib/dictate/start_dictation.md), on the real startDictation with
// a pretend mic and a pretend Parakeet that answers with how much audio it was sent.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { startDictation } from './dictate.ts';

const RATE = 16000;

async function talk(seconds: number, reply: () => number, down = false) {
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const sent: number[] = [];
  let node: { port: { onmessage: ((e: { data: Float32Array }) => void) | null }; disconnect(): void } | null = null;
  let off = down;
  const g = globalThis as Record<string, unknown>;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } } });
  g.AudioContext = class { audioWorklet = { addModule: async () => {} }; createMediaStreamSource() { return { connect() {}, disconnect() {} }; } close() { return Promise.resolve(); } };
  g.AudioWorkletNode = class { port = { onmessage: null }; constructor() { node = this as never; } disconnect() {} };
  g.fetch = async (_: string, init?: { body?: ArrayBuffer }) => {
    if (!init?.body) return Response.json({ ready: true });
    if (off) return ((off = false), Response.json({ ready: false }, { status: 503 }));
    const n = new Float32Array(init.body);
    sent.push(n.length);
    const ms = reply();
    if (ms) await new Promise((ok) => setTimeout(ok, ms));
    return Response.json({ text: `${n[0]}-${n[n.length - 1]}` }); // which samples it heard
  };
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((ok) => setImmediate(ok)); };
  const d = await startDictation(() => {}, () => {});
  await settle();
  const total = Math.round(seconds * RATE);
  for (let at = 0; at < total; at += RATE / 10) {
    node!.port.onmessage!({ data: Float32Array.from({ length: Math.min(RATE / 10, total - at) }, (_, i) => at + i) });
    mock.timers.tick(100);
    await settle();
  }
  const done = d.stop();
  let text: string | null = null;
  void done.then((t) => (text = t));
  for (let i = 0; i < 200 && text === null; i++) { mock.timers.tick(100); await settle(); }
  mock.timers.reset();
  return { sent: sent.reduce((a, b) => a + b, 0) / RATE, text: text!, total };
}
// The stretches in the text follow on from each other, from the first sample to the last.
function whole(text: string, total: number) {
  let next = 0;
  for (const part of text.split(' ')) { const [a, b] = part.split('-').map(Number); assert.equal(a, next); next = b! + 1; }
  assert.equal(next, total);
}

test('twelve seconds of speech cost at most sixty', async () => {
  const r = await talk(12, () => 0);
  console.log(`12 s said, ${r.sent.toFixed(1)} s sent`);
  assert.ok(r.sent <= 60);
  whole(r.text, r.total);
});

test('any length, any delay: at most five times, and nothing is lost', async () => {
  let seed = 7;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const seconds = 0.3 + rand() * 25;
    const r = await talk(seconds, () => Math.floor(rand() * 2500));
    assert.ok(r.sent <= 5 * seconds, `${seconds} s said, ${r.sent} s sent`);
    whole(r.text, r.total);
  }
});

test('Parakeet stopping for a moment loses nothing', async () => {
  const r = await talk(4, () => 200, true);
  whole(r.text, r.total);
});
