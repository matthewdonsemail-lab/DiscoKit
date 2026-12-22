// A certificate this computer makes for itself, so what goes to the phone over the Wi-Fi is
// encrypted. Nobody vouches for it, so the phone asks once whether to go ahead.
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const der = (tag: number, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  const n = body.length;
  return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), body]);
};
const seq = (...p: Buffer[]) => der(0x30, ...p);
const oid = (hex: string) => der(6, Buffer.from(hex, 'hex'));
const time = (ms: number) => der(0x17, Buffer.from(`${new Date(ms).toISOString().replace(/[-:T]/g, '').slice(2, 14)}Z`));

export type Cert = { address: string; key: string; cert: string; until: number };

export function makeCert(address: string): Cert {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const until = Date.now() + 390 * 86400_000;
  const how = seq(oid('2a8648ce3d040302')); // ECDSA with SHA-256
  const name = seq(der(0x31, seq(oid('550403'), der(0x0c, Buffer.from('DiscoKit on your computer')))));
  const serial = randomBytes(16);
  serial[0] = (serial[0]! & 0x7f) | 1;
  const extensions = seq(
    seq(oid('551d11'), der(4, seq(der(0x87, Buffer.from(address.split('.').map(Number)))))), // for this address
    seq(oid('551d25'), der(4, seq(oid('2b06010505070301')))), // as a web server
  );
  const body = seq(der(0xa0, der(2, Buffer.from([2]))), der(2, serial), how, name, seq(time(Date.now() - 86400_000), time(until)), name, publicKey.export({ type: 'spki', format: 'der' }), der(0xa3, extensions));
  const cert = seq(body, how, der(3, Buffer.from([0]), sign('sha256', body, privateKey)));
  return {
    address,
    until,
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    cert: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`,
  };
}
