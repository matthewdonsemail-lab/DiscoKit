// Playing on your phone, from this computer. The game itself only answers this computer; this
// is the one way in from outside, and it only opens when you turn it on. A phone gets in by
// scanning a code that works once and for ten minutes; after that it holds a key of its own.
//
// It listens on this computer's address on the Wi-Fi, encrypted (cert.ts). Settings and keys
// stay out of reach.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { request, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import { connect, type Socket } from 'node:net';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import type { Duplex } from 'node:stream';
import { makeCert, type Cert } from './cert.ts';

const COOKIE = 'discokitPhone';
const CODE_MS = 10 * 60_000;
// Never through here: the keys in .env.local, and this very switch.
const PRIVATE = /^\/api\/(env|phone)(\/|$)/;

type Saved = { on: boolean; game: number; phones: { key: string; at: string }[]; cert?: Cert };
type State = { server: Server | null; address: string; code: { value: string; until: number } | null; sockets: Set<Socket> };
export type PhoneStatus = { on: boolean; link: string | null; until: number | null; phones: number };

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

// A home or café network's address, not a virtual machine's.
export function pickAddress(all: ReturnType<typeof networkInterfaces>): string | null {
  const v4 = Object.entries(all).flatMap(([name, list]) => (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address })));
  const lan = v4.filter((a) => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address) && !/vEthernet|WSL|Docker|VirtualBox|VMware|Tailscale|VPN/i.test(a.name));
  return (lan.find((a) => /wi-?fi|wlan|^en0/i.test(a.name)) ?? lan[0])?.address ?? null;
}

const page = (body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DiscoKit</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:32px;background:#0e0c0b;color:#c5c9b5;font:18px/1.45 Georgia,serif;text-align:center}h1{font-size:24px;font-weight:400;color:#fff;margin:0 0 10px}</style>${body}</html>`;
// The code is after the #, so it's never in a request line or a log.
const PAIR = page(`<div><h1>DiscoKit</h1><p id="t">Connecting this phone…</p></div><script>
fetch('/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:location.hash.slice(1)})}).then(function(r){
if(r.ok){try{localStorage.setItem('discokitOnboarded','1')}catch(e){}location.replace('/')}else document.getElementById('t').textContent='That code has been used or is over ten minutes old. Show a new one on your computer, in Settings, and scan it.'}).catch(function(){document.getElementById('t').textContent='Your computer did not answer. Try again.'})</script>`);
const LOCKED = page('<div><h1>DiscoKit</h1><p>This phone isn’t connected. On your computer, open Settings, then Your phone, and scan the code.</p></div>');

export function createPhone(file: string, port = 8770, addressOf = () => pickAddress(networkInterfaces())) {
  const st: State = { server: null, address: '', code: null, sockets: new Set() };
  const read = (): Saved => {
    try { return { on: false, game: 3000, phones: [], ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<Saved>) }; } catch { return { on: false, game: 3000, phones: [] }; }
  };
  const save = (s: Saved) => writeFileSync(file, JSON.stringify(s, null, 2));
  const host = () => `${st.address}:${port}`;

  const keyOf = (req: IncomingMessage) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
  const known = (req: IncomingMessage) => { const k = keyOf(req); return !!k && read().phones.some((p) => p.key === hash(k)); };
  // Only by this address (no other site's name pointed at it), and changes only from its own pages.
  const straight = (req: IncomingMessage) => req.headers.host === host() && (/^(GET|HEAD)$/.test(req.method ?? '') ? true : req.headers.origin === `https://${host()}`);

  // As the game sees it: a request to localhost, marked as having come from the phone.
  const headersFor = (req: IncomingMessage, game: number) => {
    const h: Record<string, string | string[] | undefined> = { ...req.headers, host: `localhost:${game}`, 'x-forwarded-for': req.socket.remoteAddress ?? 'phone' };
    for (const k of ['x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'x-real-ip', 'forwarded', 'referer']) delete h[k];
    if (h.origin) h.origin = `http://localhost:${game}`;
    h.cookie = (req.headers.cookie ?? '').split(/;\s*/).filter((c) => c && !c.startsWith(`${COOKIE}=`)).join('; ') || undefined;
    for (const k of Object.keys(h)) if (h[k] === undefined) delete h[k];
    return h as Record<string, string | string[]>;
  };

  function pair(req: IncomingMessage, res: ServerResponse) {
    let body = '';
    req.on('data', (d: Buffer) => { body += d; if (body.length > 1000) req.destroy(); });
    req.on('end', () => {
      let given = '';
      try { given = String((JSON.parse(body) as { code?: unknown }).code ?? ''); } catch {}
      if (!st.code || Date.now() > st.code.until || !same(given, st.code.value)) return void res.writeHead(403).end();
      st.code = null;
      const key = randomBytes(32).toString('base64url');
      const s = read();
      save({ ...s, phones: [...s.phones, { key: hash(key), at: new Date().toISOString() }] });
      res.writeHead(204, { 'Set-Cookie': `${COOKIE}=${key}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` }).end();
    });
  }

  function answer(req: IncomingMessage, res: ServerResponse) {
    const path = (req.url ?? '/').split('?')[0]!;
    const html = (code: number, text: string) => void res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(text);
    if (!straight(req)) return void res.writeHead(403).end();
    if (path === '/pair') return req.method === 'POST' ? pair(req, res) : html(200, PAIR);
    if (!known(req)) return html(401, LOCKED);
    let plain = path;
    try { plain = decodeURIComponent(path); } catch {}
    if (PRIVATE.test(new URL(plain, 'http://x').pathname.replace(/\/{2,}/g, '/'))) return void res.writeHead(403, { 'Content-Type': 'application/json' }).end('{"error":"Only on your computer"}');
    const { game } = read();
    const up = request({ host: 'localhost', port: game, method: req.method, path: req.url, headers: headersFor(req, game) }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      res.flushHeaders();
      r.on('error', () => res.destroy());
      r.pipe(res);
    });
    up.on('error', () => (res.headersSent ? res.destroy() : html(502, page('<div><h1>DiscoKit</h1><p>The game isn’t running on your computer.</p></div>'))));
    res.once('close', () => up.destroy());
    req.pipe(up);
  }

  // The dev page's own live reload.
  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    if (req.headers.host !== host() || req.headers.origin !== `https://${host()}` || !known(req)) return void socket.destroy();
    const { game } = read();
    const up = connect({ host: 'localhost', port: game }, () => {
      const lines = Object.entries(headersFor(req, game)).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x) => `${k}: ${x}`));
      up.write(`GET ${req.url} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`);
      if (head.length) up.write(head);
      up.pipe(socket).pipe(up);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
    socket.on('close', () => up.destroy());
    up.on('close', () => socket.destroy());
  }

  async function open(game: number): Promise<void> {
    save({ ...read(), on: true, game });
    const address = addressOf();
    if (!address) throw new Error('This computer isn’t on Wi-Fi');
    if (st.server && st.address === address) return;
    shut();
    let { cert } = read();
    if (cert?.address !== address || cert.until < Date.now() + 86400_000) save({ ...read(), cert: (cert = makeCert(address)) });
    const server = createServer({ key: cert.key, cert: cert.cert }, answer);
    server.on('upgrade', (req, socket, head) => upgrade(req, socket, head));
    server.on('secureConnection', (s: Socket) => { st.sockets.add(s); s.once('close', () => st.sockets.delete(s)); });
    await new Promise<void>((ok, no) => { server.once('error', no); server.listen(port, address, ok); });
    Object.assign(st, { server, address });
    console.log(`[phone] open on the Wi-Fi, port ${port}`);
  }
  function shut() {
    st.server?.close();
    for (const s of st.sockets) s.destroy();
    st.server = null;
    st.code = null;
  }

  return {
    status: (): PhoneStatus => ({
      on: !!st.server && addressOf() === st.address, // moved to another Wi-Fi: a new code opens it there
      link: st.server && st.code && Date.now() < st.code.until ? `https://${host()}/pair#${st.code.value}` : null,
      until: st.code?.until ?? null,
      phones: read().phones.length,
    }),
    // Open the way in and make a new code to scan.
    async start(game: number) {
      await open(game);
      st.code = { value: randomBytes(18).toString('base64url'), until: Date.now() + CODE_MS };
    },
    stop() { shut(); save({ ...read(), on: false }); },
    // Every phone's key stops working; they'd each have to scan again.
    forget() { for (const s of st.sockets) s.destroy(); save({ ...read(), phones: [] }); },
    // Left on last time: open again, so a phone already connected still is.
    async resume() { const s = read(); if (s.on && !st.server) await open(s.game).catch((e: Error) => console.log(`[phone] not opened: ${e.message}`)); },
    close: shut,
  };
}

// One for the whole server, whatever reloads around it.
const g = globalThis as unknown as { phone?: ReturnType<typeof createPhone> };
export const phone = () => (g.phone ??= createPhone(resolve(process.cwd(), '..', 'data/phone.json')));
