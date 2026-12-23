// The writing pass's reply: JSON with the lines, the options and maybe a thought. Pure: runs
// on a computer and in a browser.
import { jsonrepair } from 'jsonrepair';

export interface ReplyLine {
  skill?: string;
  text?: string;
}

export interface ReplyOption {
  text?: string;
  skill?: string;
  difficulty?: string;
  red?: boolean;
  // say, think or act (prompt/choices.ts).
  as?: string;
  // What he did earlier that bears on it (game/marks.ts checks it).
  odds?: unknown;
}

export interface Reply {
  lines?: ReplyLine[];
  options?: ReplyOption[];
  thought?: string | null;
}

// The lines, however they were written down: as asked ({skill, text}), under another name, as
// "LOGIC — ..." strings, or as {"Logic": "..."}. A line in the wrong wrapping is still a line.
export function linesOf(raw: unknown): ReplyLine[] {
  const one = (x: unknown): ReplyLine[] => {
    if (typeof x === 'string') {
      const m = /^\W*([A-Za-z][A-Za-z/' -]{2,40}?)\W*?\s*(?:\[[^\]]*\]\s*)?(?:[—–:]|--? )\s*([\s\S]+)$/.exec(x);
      return m ? [{ skill: m[1].trim(), text: m[2].trim() }] : [];
    }
    if (!x || typeof x !== 'object' || Array.isArray(x)) return [];
    const o = x as Record<string, unknown>;
    const pick = (...keys: string[]) => keys.map((k) => o[k]).find((v): v is string => typeof v === 'string' && !!v.trim());
    const skill = pick('skill', 'who', 'voice', 'speaker', 'name'), text = pick('text', 'line', 'says', 'said');
    if (skill && text) return [{ ...o, skill, text }];
    return Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' && !/^(skill|text|who|voice|speaker|name|line|as|to)$/.test(k) && v.trim() ? [{ skill: k, text: v }] : []));
  };
  if (typeof raw === 'string') return raw.split(/\n+/).flatMap(one);
  return Array.isArray(raw) ? raw.flatMap(one) : one(raw);
}

const tidyReply = (r: Reply): Reply => {
  const all = r as Record<string, unknown>;
  return { ...r, lines: ['lines', 'voices', 'exchange', 'dialogue'].map((k) => linesOf(all[k])).find((l) => l.length) ?? [] };
};

// As written; failing that, with small slips mended (a stray or missing bracket, a bare
// quote, a trailing comma), so one wrong brace doesn't throw away a good turn. If the
// mend loses the options, the parts are pulled out one by one.
export function parseReply(text: string): Reply {
  const body = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  try {
    return tidyReply(JSON.parse(body) as Reply);
  } catch (first) {
    let fixed: Reply | null = null;
    try {
      fixed = JSON.parse(jsonrepair(body)) as Reply;
    } catch {}
    const part = (key: string): unknown => {
      const at = body.indexOf(`"${key}"`);
      if (at < 0) return null;
      const open = body.indexOf('[', at);
      if (open < 0) return null;
      let depth = 0, inStr = false;
      for (let i = open; i < body.length; i++) {
        const c = body[i];
        if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
        if (c === '"') inStr = true;
        else if (c === '[') depth++;
        else if (c === ']' && --depth === 0) { try { return JSON.parse(jsonrepair(body.slice(open, i + 1))); } catch { return null; } }
      }
      return null;
    };
    const lines = fixed?.lines ?? part('lines');
    const options = fixed?.options ?? part('options');
    if (!Array.isArray(lines) || !lines.length) throw first;
    console.log('[life] reply had a JSON slip; mended');
    return { ...(fixed ?? {}), lines: linesOf(lines), options: Array.isArray(options) ? (options as ReplyOption[]) : [], thought: fixed?.thought ?? null };
  }
}
