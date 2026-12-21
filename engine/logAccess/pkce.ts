// PKCE (S256), which log's OAuth server requires of every client.
import { createHash, randomBytes } from 'node:crypto';

const base64url = (buf: Buffer) => buf.toString('base64url');

export const randomToken = (bytes = 32): string => base64url(randomBytes(bytes));

export const challengeOf = (verifier: string): string => base64url(createHash('sha256').update(verifier).digest());
