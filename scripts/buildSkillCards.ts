// A card for each of the 24 skills (data/skillCards.json), the way liigoQi/disco-elysium
// defines them: what the skill is, the situations it speaks up in, its personality and its
// flaw, how it sounds at high and low level, what a success and a failure look like, how it
// talks, and a handful of example lines for its voice only. Written by SubQ Savant from the
// skill's wiki entry and a spread of its real game lines. Run again to rebuild.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { savant, loadCast } from '../engine/index.ts';
import { jsonrepair } from 'jsonrepair';
import type { Skill, SkillCards } from '../engine/index.ts';

const repo = resolve(import.meta.dirname, '..');
const out = resolve(repo, 'data/skillCards.json');
const skills: Skill[] = JSON.parse(readFileSync(resolve(repo, 'discoelysiumgame/skills/index.json'), 'utf8'));
const cast = loadCast(resolve(repo, 'data/disco-api/disco.db'), skills);
const cards: SkillCards = existsSync(out) && !process.argv.includes('--fresh') ? JSON.parse(readFileSync(out, 'utf8')) : {};

const ASK = (s: Skill, lines: string[]): string => `You are writing a character card for "${s.name}", one of the 24 skills in Disco Elysium: a voice inside the player's head. The card will guide an AI that voices this skill reacting to a real person's real life (not the game). Use the skill's official entry and its real lines below to understand who it is and how it talks.

OFFICIAL ENTRY
${s.name} (${s.attribute}): ${s.tagline}
Cool for: ${s.coolFor}
${s.description}

${lines.length} OF ITS REAL LINES FROM THE GAME (spread across the whole game):
${lines.map((l) => `- ${l}`).join('\n')}

Write the card as JSON only, in English:
{
 "ability": "what this skill is and does, 2-3 sentences",
 "triggers": ["8-12 concrete kinds of moment in a person's real life when this skill speaks up (e.g. 'someone tells you a number that doesn't add up')"],
 "personality": "its personality, attitude and agenda, 2-3 sentences",
 "flaw": "how it misleads or overreaches, 1-2 sentences",
 "high": "how it sounds when strong",
 "low": "how it sounds when weak",
 "success": "what a successful passive check sounds like",
 "failure": "what a failed one sounds like: it misfires, shows the opposite of its ability",
 "speech": ["6-8 concrete rules of how it talks: sentence length, rhythm, diction, address, punctuation habits, tics"],
 "examples": ["5 short example lines in its voice reacting to ordinary modern situations (work, money, a phone, a bad night), NOT about the game world, no game names or places"]
}`;

for (const s of skills) {
  if (cards[s.id]) continue;
  const all = cast.get(s.id)!.lines.map((l) => l.text).filter((t) => t.length > 25 && t.length < 400);
  const step = Math.max(1, Math.floor(all.length / 140));
  const lines = all.filter((_, i) => i % step === 0).slice(0, 140);
  const t = Date.now();
  const res = await savant([{ role: 'user', content: ASK(s, lines) }], 12000);
  const body = res.text.slice(res.text.indexOf('{'), res.text.lastIndexOf('}') + 1);
  try {
    cards[s.id] = { name: s.name, attribute: s.attribute, ...JSON.parse(jsonrepair(body)) };
    writeFileSync(out, JSON.stringify(cards, null, 1));
    console.log(`[cards] ${s.name}: ${cards[s.id].triggers?.length ?? 0} triggers, ${cards[s.id].examples?.length ?? 0} examples (${((Date.now() - t) / 1000).toFixed(0)}s, ${res.usage?.prompt_tokens ?? 0} in / ${res.usage?.completion_tokens ?? 0} out)`);
  } catch (e) {
    console.log(`[cards] ${s.name}: failed to read (${(e as Error).message}); run again`);
  }
}
console.log(`[cards] ${Object.keys(cards).length} of 24 in data/skillCards.json`);
process.exit(0);
