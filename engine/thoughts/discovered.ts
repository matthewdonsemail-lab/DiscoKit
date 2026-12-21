// The Thought Cabinet, discovered from your life. scripts/pairThoughts.py pairs each thought's
// own words (its problem text and the voice lines that name it) with your messages through
// log-cli's semantic search, and GLiNER keeps a pair when both sides land on the same
// situation, the same way pairSkills.py pairs the skills. This reads what it wrote.
import { resolve } from 'node:path';
import { readJson } from '../utils/json.ts';
import { REPO_FILES } from '../constants/files.ts';
import type { Discovered, DiscoveredThought } from '../types/index.ts';

export function loadDiscovered(out: string): Discovered | null {
  return readJson<Discovered>(out);
}

// Each thought your messages turned up, by id ({} if the file isn't there).
export const discoveredIn = (repo: string): Record<string, DiscoveredThought> => loadDiscovered(resolve(repo, REPO_FILES.discovered))?.thoughts ?? {};
