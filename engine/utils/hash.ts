// Short content hashes, for cache keys and file names.
import { createHash } from 'node:crypto';

export const sha1 = (s: string, length = 16): string => createHash('sha1').update(s).digest('hex').slice(0, length);
