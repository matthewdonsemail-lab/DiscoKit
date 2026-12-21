// Where the speakers' game lines met your life (discoelysiumgame/data/pairs.json, from
// scripts/pairSkills.py), for the turn's brief.
import { PLAYER } from '../config/player.ts';
import { resolve } from 'node:path';
import { GAME_FILES } from '../constants/files.ts';
import { readJson } from '../utils/json.ts';
import { day } from '../utils/text.ts';

interface SkillPairs {
  skill: string;
  pairs?: { situation: string; game: { text: string }; you: { at?: string; lines: { who: string; text: string }[] } }[];
}

export function pairsFor(root: string, names: string[]): string[] {
  const all = readJson<SkillPairs[]>(resolve(root, GAME_FILES.pairs));
  if (!all) return [];
  return names.flatMap((n) =>
    (all.find((s) => s.skill === n)?.pairs ?? []).slice(0, 6).map((p) => `${n} [${p.situation}]: "${p.game.text}" — ${PLAYER} (${day(p.you.at)}): "${p.you.lines.filter((l) => l.who === 'You').map((l) => l.text).join(' / ')}"`),
  );
}
