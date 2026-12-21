// SubQ Savant: where it is, which model, and how many tokens it takes.

export const SUBQ_URL = 'https://api.subq.ai/v1/chat/completions';
export const SUBQ_MODEL = process.env.SUBQ_VOICE_MODEL ?? 'subq-savant-1.4';

// SubQ's per-minute token limit (5.5M on the Start tier; cached tokens count too). Every tool
// round resends the whole ~700k context, so a turn that looks things up fast runs into it.
export const TPM = Number(process.env.LIFE_SUBQ_TPM ?? 5_500_000);
export const BUDGET = TPM * 0.9;
