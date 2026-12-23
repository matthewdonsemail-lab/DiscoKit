// The round is a floor, not the whole. Each voice is given its own room by its level -- a
// level-1 voice gets a clause, a level-5 one can follow a thought -- and the strongest voice
// that spoke is allowed one more turn after the others, so the voices build on each other
// instead of each saying exactly one fixed line. Pure: runs on a computer and in a browser.

// Most words for one line, by level 1 to 5.
const LINE_WORDS = [16, 22, 30, 38, 48];

export const allowanceOf = (level: number): number => LINE_WORDS[Math.min(LINE_WORDS.length, Math.max(1, Math.round(level) || 1)) - 1];

// The last number in a shape's "4 to 7": the most lines it runs to.
export const mostLines = (lines: string): number => {
  const all = lines.match(/\d+/g);
  return all ? Number(all[all.length - 1]) : 8;
};

// Whether a voice that has already spoken gets another turn: only a strong one, only once,
// and only while the round is still short of its shape's length.
export const maySpeakAgain = ({ level, spoken, round, most }: { level: number; spoken: number; round: number; most: number }): boolean => level >= 4 && spoken < 2 && round < most;
