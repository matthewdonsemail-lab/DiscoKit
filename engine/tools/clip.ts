// An answer cut to size before it goes back to the writer, saying how much was left out.
import { CAP } from './constants.ts';

export const clip = (s: string, cap: number = CAP): string => (s.length > cap ? `${s.slice(0, cap)}\n… (${s.length - cap} more characters cut)` : s);
