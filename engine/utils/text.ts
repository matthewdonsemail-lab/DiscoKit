// Text helpers: the words that matter in a line, lines cleaned for the page, token estimates.

export const STOP = new Set(
  `a about after all am an and any are as at be because been but by can could did do does don for from get got had has
  have he her here him his how i if in into is it its just like me more my no not now of on one or our out so some than
  that the their them then there they this to too up us was we were what when which who why will with would you your
  yeah yes oh okay ok really thing things going know think want say said make made way back even still well don't it's
  you're i'm that's there's can't won't`.split(/\s+/),
);

// The words in a text worth matching on: lower case, 3+ letters, no stop words.
export const words = (t: unknown): string[] => (String(t).toLowerCase().match(/[a-z][a-z']+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w));

// A line with its delivery directions ([say it softly], [sigh]) taken out, for the page.
export const unbracket = (t: unknown): string => String(t ?? '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+([,.;:!?…])/g, '$1').replace(/\s+/g, ' ').replace(/^["“]|["”]$/g, '').trim();

// A game line without its markup.
export const clean = (t: unknown): string => String(t ?? '').replace(/\[[^\]]*\]/g, '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();

// About how many tokens a string (or anything, as JSON) is.
export const tokensOf = (x: unknown): number => Math.round((typeof x === 'string' ? x : JSON.stringify(x)).length / 4);

export const day = (at: string | null | undefined): string => (at ?? '').slice(0, 10);
