// Small promise helpers.

export const sleep = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
