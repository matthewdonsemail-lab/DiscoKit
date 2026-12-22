// The way in for phones (phone.ts), against a stand-in for the game; and its QR codes.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { X509Certificate } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { request } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { makeCert } from './cert.ts';
import { createPhone, pickAddress } from './phone.ts';
import { qr } from '../lib/qr.ts';

const dir = mkdtempSync(join(tmpdir(), 'dk-phone-'));
let saw: { url?: string; headers: IncomingHttpHeaders } | null = null;
const game = createServer((q, s) => { saw = { url: q.url, headers: q.headers }; s.end('the game'); }).listen(0, 'localhost');
await new Promise((ok) => game.once('listening', ok));
const gamePort = (game.address() as AddressInfo).port;
const PORT = 18770;
const make = () => createPhone(join(dir, 'phone.json'), PORT, () => '127.0.0.1');
const phone = make();
after(() => { phone.close(); game.close(); game.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });

const ask = (path: string, headers: Record<string, string> = {}, method = 'GET', body = '') =>
  new Promise<{ status: number; body: string; cookie: string }>((ok, no) => {
    const r = request({ host: '127.0.0.1', port: PORT, path, method, rejectUnauthorized: false, agent: false, headers: { host: `127.0.0.1:${PORT}`, ...headers } }, (s) => {
      let b = '';
      s.on('data', (d) => (b += d)).on('end', () => ok({ status: s.statusCode!, body: b, cookie: String(s.headers['set-cookie'] ?? '') }));
    });
    r.on('error', no);
    r.end(body);
  });
const origin = `https://127.0.0.1:${PORT}`;
const pair = (code: string, from = origin) => ask('/pair', { origin: from }, 'POST', JSON.stringify({ code }));

let cookie = '';
test('nothing without a code, and a code works once', async () => {
  await phone.start(gamePort);
  assert.equal((await ask('/')).status, 401);
  assert.equal((await ask('/api/session')).status, 401);
  const code = phone.status().link!.split('#')[1]!;
  assert.equal((await pair('wrong')).status, 403);
  assert.equal((await pair(code, 'http://evil.example')).status, 403);
  const got = await pair(code);
  assert.equal(got.status, 204);
  assert.match(got.cookie, /HttpOnly; Secure; SameSite=Lax/);
  cookie = got.cookie.split(';')[0]!;
  assert.equal((await pair(code)).status, 403);
  assert.equal(phone.status().link, null);
  assert.equal((await ask('/', { cookie })).body, 'the game');
  assert.equal(saw!.headers.cookie, undefined); // its key stays here
  assert.equal(saw!.headers.host, `localhost:${gamePort}`);
});

test('the keys and the switch stay on the computer, and other sites are kept out', async () => {
  for (const path of ['/api/env', '/api/phone', '/api//env', '/api/%65nv', '/api/x/../env', '/api/env/']) assert.equal((await ask(path, { cookie })).status, 403, path);
  assert.equal((await ask('/api/turn', { cookie, origin: 'http://evil.example' }, 'POST', '{}')).status, 403);
  assert.equal((await ask('/api/turn', { cookie }, 'POST', '{}')).status, 403);
  assert.equal((await ask('/api/turn', { cookie, origin }, 'POST', '{}')).status, 200);
  assert.equal(saw!.headers.origin, `http://localhost:${gamePort}`);
  assert.equal((await ask('/', { cookie, host: 'evil.example' })).status, 403);
});

test('a phone stays connected over a restart, until it is disconnected', async () => {
  phone.close();
  await assert.rejects(ask('/', { cookie }));
  const again = make();
  await again.resume();
  assert.equal((await ask('/', { cookie })).status, 200);
  again.forget();
  assert.equal((await ask('/', { cookie })).status, 401);
  again.stop();
  await make().resume();
  await assert.rejects(ask('/'));
});

test('only a Wi-Fi or home network is used', () => {
  const at = (address: string) => [{ address, family: 'IPv4', internal: false }] as never;
  assert.equal(pickAddress({ Tailscale: at('100.82.1.2'), 'Wi-Fi': at('192.168.1.5') }), '192.168.1.5');
  assert.equal(pickAddress({ 'vEthernet (WSL)': at('172.20.1.1'), 'Wi-Fi': at('192.168.1.5') }), '192.168.1.5');
  assert.equal(pickAddress({ Ethernet: at('8.8.8.8') }), null);
});

test('its certificate is for its address, and signed with its own key', () => {
  const c = new X509Certificate(makeCert('192.168.1.5').cert);
  assert.equal(c.checkIP('192.168.1.5'), '192.168.1.5');
  assert.ok(c.verify(c.publicKey));
  assert.ok(new Date(c.validTo).getTime() > Date.now());
});

test('QR codes: the right size, and too long is refused', () => {
  assert.equal(qr('x').length, 21);
  assert.equal(qr('x'.repeat(106)).length, 37);
  assert.throws(() => qr('x'.repeat(107)));
});
