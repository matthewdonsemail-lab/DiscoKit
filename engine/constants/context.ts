// How much goes to SubQ: the life context, the reply, and when a thread is compacted.

// Tokens of your conversations in the fixed prefix.
export const LIFE_TOKENS = Number(process.env.LIFE_CONTEXT_TOKENS ?? 300_000);
// SubQ Savant's window is 4M tokens; past about 2M it gets less accurate, so the thread
// is compacted there: its older turns folded into a summary, the newest kept word for word.
export const WINDOW = 4_000_000;
export const REPLY_TOKENS = Number(process.env.LIFE_REPLY_TOKENS ?? 16000); // reasoning + the reply itself
export const COMPACT_AT = Number(process.env.LIFE_COMPACT_AT ?? 2_000_000);
export const KEEP_TURNS = 40; // turns kept word for word after a compaction
