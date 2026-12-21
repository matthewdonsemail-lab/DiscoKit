// Your own handles in log.db: lines from these are yours ("You"). Set LIFE_OWNER_HANDLES in
// .env.local; vite.config.ts hands them to the page as __OWNER_HANDLES__.
export const ME: ReadonlySet<string> = new Set(__OWNER_HANDLES__);
