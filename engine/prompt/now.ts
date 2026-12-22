// What time it is for him, and leaving him alone about it. Nothing used to tell the voices the
// time, so they made it up: always night, always "tonight", and then sent him to bed. Now
// they're given the clock, and a line that tells him to sleep, rest or put it off is taken out
// before he sees it, unless he brought it up. Pure: on a computer and in a browser.
import { PLAYER } from '../config/player.ts';
import type { Turn } from '../types/index.ts';

// His own clock: the computer's, or the browser's.
const ZONE = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
const parts = (ms: number, zone: string) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((p) => [p.type, p.value]));

export const partOfDay = (hour: number): string => (hour < 5 ? 'the middle of the night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night');

// "Wed 23 December, 01:41"
export function localTime(at: string | number | null | undefined, zone = ZONE()): string {
  const ms = typeof at === 'number' ? at : Date.parse(at ?? '');
  if (!Number.isFinite(ms)) return '';
  const p = parts(ms, zone);
  return `${p.weekday!.slice(0, 3)} ${p.day} ${p.month}, ${p.hour}:${p.minute}`;
}

// "2026-12-23 01:41", on his clock.
export function localStamp(at: string | null | undefined, zone = ZONE()): string {
  const ms = Date.parse(at ?? '');
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(ms);
}

const HOUR = 3_600_000;
export const ago = (ms: number): string => {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 2) return 'a moment';
  if (min < 90) return `${min} minutes`;
  const h = Math.round(min / 60);
  return h < 36 ? `${h} hours` : `${Math.round(h / 24)} days`;
};

export function nowForPrompt(turns: Turn[], now = Date.now(), zone = ZONE()): string {
  const p = parts(now, zone);
  const mine = turns.filter((t) => t.who === 'You' && t.at).map((t) => Date.parse(t.at!)).filter((x) => Number.isFinite(x) && x <= now);
  const last = mine.at(-1);
  // This sitting: back through his turns until a gap of more than an hour.
  let from = now;
  for (const t of [...mine].reverse()) { if (from - t > HOUR) break; from = t; }
  const hour = Number(p.hour);
  return `RIGHT NOW, on ${PLAYER}'s own clock: ${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}, ${partOfDay(hour)} (${zone}).${last == null ? '' : ` He last spoke here ${ago(now - last)} ago${now - last > HOUR ? ', so this is a new sitting: things may have moved on' : from < now - 10 * 60_000 ? `, and has been at it for ${ago(now - from)}` : ''}.`}
- This is the only clock. Times ending in Z in tools and logs are UTC: convert them. "Tonight", "today" and "tomorrow" in old lines, notes and tasks meant the day they were written, not now.
- ${hour >= 17 || hour < 5 ? 'It is dark out, and that is all it means.' : `It is ${partOfDay(hour)}: nothing is "tonight" or "this late", nobody is up past anything.`} The time is a fact of the scene, worth a passing word at most. Most lines don't mention it.
- His hours are his own. Being up at any hour is normal for him. NEVER tell him, in any voice, joke, option or task, to sleep, rest, take a break, eat, drink water, stop for the day, or leave it until later or the morning. Only if he raises it himself, and then answer what he said.`;
}

// His message, with when he said it if there was a gap before it.
export function saidAt(t: Turn, before: Turn | undefined, zone = ZONE()): string {
  const at = Date.parse(t.at ?? ''), was = Date.parse(before?.at ?? '');
  if (!Number.isFinite(at) || (Number.isFinite(was) && at - was < HOUR)) return '';
  return `[${localTime(at, zone)}${Number.isFinite(was) ? `, ${ago(at - was)} later` : ''}] `;
}

const REST = String.raw`(?:sleep|bed|rest|lie down|nap|a nap|shut-?eye)`;
const NAG = new RegExp(
  [
    String.raw`\b(?:go|get|off|crawl|head) (?:back |straight |on )?(?:off )?to (?:sleep|bed)\b`,
    String.raw`\b(?:get|grab|have|catch) (?:some|a bit of|a little|a few hours'?(?: of)?|a) (?:sleep|rest|shut-?eye|kip|nap|break|lie-?down)\b`,
    String.raw`(?:^|[,;:.!?]|--|—|\b(?:and|then|now|just|please|go|so)) (?:then )?(?:you )?(?:sleep|rest|lie down)(?: now| on it| first| tonight| (?:for )?(?:\w+ )?hours?)?\s*(?:[.!,;]|$|--|and\b)`,
    String.raw`^(?:sleep|rest|lie down)(?: now| on it| first| tonight| (?:for )?(?:\w+ )?hours?)?\s*(?:[.!,;]|$|--|and\b)`,
    String.raw`(?<!\b(?:when|if|because|until|that) )\byou(?:'d| had)? (?:really |just |probably )?(?:need|should|must|ought to|have to|better|could use) (?:to |some |a |go )*(?:${REST}|break)\b`,
    String.raw`\b(?:call it (?:a night|a day)(?! out| off| of)|early night|sleep on it|log off (?:now|for)|take a (?:break|nap|rest))\b`,
    String.raw`\b(?:close|shut) (?:the|your) (?:laptop|lid|computer)\b`,
    String.raw`\b(?:put|set) (?:the|your) phone down\b`,
    String.raw`\b(?:leave|save|do|finish|send|fix|write|sort) (?:it|that|this|the rest) (?:for |until |till |in |to )?(?:later|tomorrow|the morning|after you(?:'ve)? (?:sleep|slept))\b`,
    String.raw`\b(?:it can|that can|this can|can) wait (?:until|till|for) (?:tomorrow|the morning|morning|later)\b`,
  ].join('|'), 'i');

// Did he bring it up himself (and not to tell them to stop)?
const RAISED = /\b(sleep|slept|asleep|bed|tired|exhausted|knackered|nap|rest|insomnia|take a break|do it (?:later|tomorrow))\b/i;
const STOP_IT = /\b(stop|don'?t|dont|quit|enough|keeps?|always)\b.{0,60}\b(sleep|bed|rest|later|tomorrow)\b/i;
export const raisedRest = (said: string | null): boolean => !!said && RAISED.test(said) && !STOP_IT.test(said);

export const nags = (text: string): boolean => NAG.test(text.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim());

// A line without the sentences that send him to bed; '' if that's all it was.
export function withoutNags(text: string): string {
  if (!nags(text)) return text;
  const kept = (text.match(/[^.!?]+(?:[.!?]+["'”’]*|$)/g) ?? [text]).filter((s) => !nags(s)).join('').trim();
  return /[a-z]/i.test(kept.replace(/\[[^\]]*\]/g, '')) ? kept : '';
}
