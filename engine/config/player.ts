// Who's playing: their name and their own handles in log.db. Personal, so never in the code:
// on a computer, LIFE_PLAYER_NAME and LIFE_OWNER_HANDLES (comma-separated) in .env.local
// (gitignored) or the environment; in a browser (the web version), what the page set on
// globalThis.__discokitPlayer from the player's own settings before loading the engine.
// Read once, when the engine loads. Works in Node and in a browser: no Node imports up front.

type BrowserPlayer = { name?: string; handles?: string[]; aliases?: string[] };
const browser = (globalThis as { __discokitPlayer?: BrowserPlayer }).__discokitPlayer;

// Node's fs and path when running in Node (not bundled for a browser).
const nodeModules = (() => {
  const get = typeof process !== 'undefined' ? (process as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule : undefined;
  if (typeof get !== 'function') return null;
  return { fs: get('node:fs') as typeof import('node:fs'), path: get('node:path') as typeof import('node:path') };
})();

// A setting from the repo's .env.local (the Vite game and the scripts run from the repo, the
// Next.js app from web/), then the environment.
function setting(name: string): string | null {
  if (nodeModules) {
    const { fs, path } = nodeModules;
    for (const dir of [process.cwd(), path.resolve(process.cwd(), '..')]) {
      const file = path.resolve(dir, '.env.local');
      if (!fs.existsSync(file)) continue;
      const m = new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`, 'm').exec(fs.readFileSync(file, 'utf8'));
      const value = m?.[1]?.trim().replace(/^["']|["']$/g, '');
      if (value) return value;
    }
  }
  return (typeof process !== 'undefined' ? process.env?.[name] : undefined) ?? null;
}

const list = (v: string | null | undefined): string[] => (v ?? '').split(',').map((h) => h.trim()).filter(Boolean);

// The name the skills and the writer use for the player.
export const PLAYER = browser?.name?.trim() || setting('LIFE_PLAYER_NAME')?.trim() || 'Player';

// The player's own accounts in log.db, as they appear on its lines ("@handle: ...").
export const OWNER_HANDLES: string[] = browser?.handles ?? list(setting('LIFE_OWNER_HANDLES'));

// Other names the player goes by (comma-separated), never matched as someone else.
export const PLAYER_ALIASES: string[] = [PLAYER, ...(browser?.aliases ?? list(setting('LIFE_PLAYER_ALIASES')))].map((n) => n.trim().toLowerCase()).filter(Boolean);

if (!browser && nodeModules && !OWNER_HANDLES.length) console.warn('[life] LIFE_OWNER_HANDLES is not set (.env.local): none of your conversations will be recognised as yours');
