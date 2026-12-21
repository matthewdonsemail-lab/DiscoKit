// Pull each of the 24 skills from the Disco Elysium wiki (discoelysium.fandom.com)
// into discoelysiumgame/skills/: one JSON per skill, its wiki portrait, and index.json.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const API = 'https://discoelysium.fandom.com/api.php';
const UA = 'discoelysiumink-dev/1.0 (local fan-game template)';
const out = resolve(import.meta.dirname, '../discoelysiumgame/skills');

const SKILLS: Record<string, string[]> = {
  Intellect: ['Logic', 'Encyclopedia', 'Rhetoric', 'Drama', 'Conceptualization', 'Visual Calculus'],
  Psyche: ['Volition', 'Inland Empire', 'Empathy', 'Authority', 'Esprit de Corps', 'Suggestion'],
  Physique: ['Endurance', 'Pain Threshold', 'Physical Instrument', 'Electrochemistry', 'Shivers', 'Half Light'],
  Motorics: ['Hand/Eye Coordination', 'Perception', 'Reaction Speed', 'Savoir Faire', 'Interfacing', 'Composure'],
};

const id = (name: string): string => name.toLowerCase().replace(/[^a-z]/g, '');

async function api(params: Record<string, string | number>): Promise<unknown> {
  const query = Object.entries({ format: 'json', ...params }).map(([k, v]): [string, string] => [k, String(v)]);
  const url = `${API}?${new URLSearchParams(query)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// Strip wiki markup down to plain text.
const plain = (s: string): string =>
  s
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// The wiki API answers in JSON of its own shape; read only what we use, and fail loudly
// if it isn't there.
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function parsedPage(res: unknown): { title: string; wikitext: string } {
  const page = isRecord(res) ? res.parse : undefined;
  const wikitext = isRecord(page) && isRecord(page.wikitext) ? page.wikitext['*'] : undefined;
  if (!isRecord(page) || typeof page.title !== 'string' || typeof wikitext !== 'string') throw new Error(`unexpected parse response: ${JSON.stringify(res).slice(0, 200)}`);
  return { title: page.title, wikitext };
}

function imageUrl(res: unknown): string | undefined {
  const pages = isRecord(res) && isRecord(res.query) ? res.query.pages : undefined;
  if (!isRecord(pages)) throw new Error(`unexpected query response: ${JSON.stringify(res).slice(0, 200)}`);
  const first = Object.values(pages)[0];
  const info = isRecord(first) && Array.isArray(first.imageinfo) ? first.imageinfo[0] : undefined;
  return isRecord(info) && typeof info.url === 'string' ? info.url : undefined;
}

function parse(wikitext: string) {
  const image = wikitext.match(/\|image\s*=\s*(?:File:)?([^\n|]+)/)?.[1]?.trim();
  const section = wikitext.split(/==\s*Description\s*==/)[1]?.split(/\n==[^=]/)[0] ?? '';
  const paras = section
    .split(/\n\s*\n/)
    .map(plain)
    .filter(Boolean);
  const tagline = paras[0] ?? '';
  const coolFor = paras.find((p) => p.startsWith('Cool for:'))?.replace('Cool for:', '').trim() ?? '';
  const description = paras.filter((p) => p !== tagline && !p.startsWith('Cool for:')).join('\n\n');
  return { image, tagline, coolFor, description };
}

await mkdir(out, { recursive: true });
const index: { id: string; name: string; attribute: string; tagline: string; coolFor: string; description: string; portrait: string | null; source: string }[] = [];

for (const [attribute, names] of Object.entries(SKILLS)) {
  for (const name of names) {
    const page = parsedPage(await api({ action: 'parse', page: name, prop: 'wikitext', redirects: 1 }));
    const info = parse(page.wikitext);
    let portrait: string | null = null;
    if (info.image) {
      const src = imageUrl(await api({ action: 'query', titles: `File:${info.image}`, prop: 'imageinfo', iiprop: 'url' }));
      if (src) {
        const img = await fetch(src, { headers: { 'User-Agent': UA } });
        portrait = `${id(name)}.png`;
        await writeFile(resolve(out, portrait), Buffer.from(await img.arrayBuffer()));
      }
    }
    const skill = {
      id: id(name),
      name,
      attribute,
      tagline: info.tagline,
      coolFor: info.coolFor,
      description: info.description,
      portrait,
      source: `https://discoelysium.fandom.com/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    };
    await writeFile(resolve(out, `${skill.id}.json`), JSON.stringify(skill, null, 2) + '\n');
    index.push(skill);
    console.log(`${attribute.padEnd(9)} ${name.padEnd(22)} ${portrait ? 'portrait' : 'no portrait'}  ${info.tagline}`);
  }
}

await writeFile(resolve(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`\n${index.length} skills saved to ${out}`);
