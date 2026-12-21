// Skill-check timing and drawing, measured from the game's own check beats.

// From the beats: the pick, a held pause with the portrait up, then the result (ms).
export const RESULT_AFTER = 1300;

// While a check resolves, the film strip down the column's edges runs upward.
export const STRIP_SPEED = 5200; // px/s, fast like the game's; with a 520 px step that's still the video's 10 clicks a second
export const STRIP_STEP = 520;

// Which of a die face's 3×3 cells hold a pip, for each number.
export const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

// A line waits this long for its audio (cloning and speaking it takes a few seconds),
// then shows silent. A new skill's first voice can wait on Inworld's 2 clones a minute.
export const AUDIO_WAIT = 90000;
