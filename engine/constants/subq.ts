// SubQ Savant: where it is, which model, and how many tokens it takes.

export const SUBQ_URL = process.env.SUBQ_URL ?? 'https://api.subq.ai/v1/chat/completions'; // SUBQ_URL: a stand-in, for tests
export const SUBQ_MODEL = process.env.SUBQ_VOICE_MODEL ?? 'subq-savant-1.4';

// How long Savant reasons before it writes: low, high (its own default) or max. Its hidden
// reasoning was most of every turn's wait, so low unless you'd rather wait for more.
export const SUBQ_EFFORT = process.env.LIFE_SUBQ_EFFORT ?? 'low';

// SubQ's per-minute token limit (5.5M on the Start tier; cached tokens count too). Every tool
// round resends the whole ~700k context, so a turn that looks things up fast runs into it.
export const TPM = Number(process.env.LIFE_SUBQ_TPM ?? 5_500_000);
export const BUDGET = TPM * 0.9;
