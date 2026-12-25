// How a tool call and what came back are laid out in the steps (components/game/ToolView.tsx):
// a command split where it joins and coloured by its parts, an edit as what went and what came,
// and an output as what it is: a table, a list, numbered code, JSON, a diff, an error.
// Pure, and nothing is lost: only spaces and line breaks differ from what was really run.

export type Kind = 'cmd' | 'flag' | 'str' | 'op' | 'var' | 'num' | 'kw' | 'key' | 'path' | 'dim';
export type Tok = { t: string; c?: Kind };
export type CodeLine = { toks: Tok[]; n?: string; mark?: '+' | '-' | '@'; deep?: number };
export type Block =
  | { kind: 'code'; lines: CodeLine[]; bad?: boolean }
  | { kind: 'rows'; cells: string[][] }
  | { kind: 'list'; items: { tag?: string; name?: string; text: string }[] }
  | { kind: 'head'; text: string }
  | { kind: 'text'; lines: string[] };
export type Ask = { tag: string; title?: string; note?: string; block?: Block };

const SQL = /^(select|from|where|and|or|not|null|is|in|like|order|group|by|limit|offset|join|left|inner|on|as|insert|into|values|update|set|delete|create|table|index|if|exists|drop|alter|pragma|with|having|distinct|union|all|case|when|then|else|end|desc|asc|count|sum|min|max|avg|coalesce|substr|length)$/i;
const CODE = /^(import|export|from|const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|type|interface|async|await|try|catch|finally|throw|typeof|instanceof|in|of|default|as|def|elif|pass|with|lambda|not|and|or|is|None|True|False|true|false|null|undefined|fn|pub|use|struct|enum|impl|match|package|func|echo|fi|done|then|void)$/;

const clean = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\u001b\[[\d;]*[A-Za-z]/g, '');

// A quoted piece of a command: SQL inside it is coloured as SQL.
function quoted(s: string): Tok[] {
  if (!/^["']?\s*(select|insert|update|delete|create|pragma|with)\s/i.test(s)) return [{ t: s, c: 'str' }];
  return (s.match(/'[^']*'|\w+|\s+|[^\w\s']+|'/g) ?? [s]).map((t, i, all): Tok => (
    (i === 0 || i === all.length - 1) && /^["']/.test(t) ? { t, c: 'str' }
      : SQL.test(t) ? { t, c: 'kw' } : /^\d+$/.test(t) ? { t, c: 'num' } : /^'/.test(t) ? { t, c: 'str' } : { t }));
}

// A shell command, a line for each thing it does: && || and ; start a new one, a pipe goes on
// under what it takes from. Loops, brackets and heredocs are left as they were written.
export function shellLines(command: string): CodeLine[] {
  const s = clean(command).trim();
  const lines: CodeLine[] = [{ toks: [] }];
  const put = (t: string, c?: Kind) => void lines.at(-1)!.toks.push(c ? { t, c } : { t });
  const next = (deep = 0) => {
    const last = lines.at(-1)!;
    while (last.toks.length && !last.toks.at(-1)!.t.trim()) last.toks.pop();
    if (last.toks.length) lines.push({ toks: [], ...(deep ? { deep } : {}) });
    else if (deep) last.deep = deep;
  };
  const long = s.length > 60;
  let i = 0, inside = 0, loop = 0, first = true; // first: the next word is a command
  while (i < s.length) {
    const rest = s.slice(i);
    let m: RegExpExecArray | null;
    if (rest[0] === '\n') {
      next();
      first = true;
      i++;
    } else if ((m = /^[ \t]+/.exec(rest))) {
      if (lines.at(-1)!.toks.length) put(m[0]);
      i += m[0].length;
    } else if ((m = /^\\\n\s*/.exec(rest))) {
      put(' ');
      i += m[0].length;
    } else if ((m = /^<<-?\s*(["']?)(\w+)\1/.exec(rest))) {
      // To its end word, just as it is.
      const end = new RegExp(`\\n[ \\t]*${m[2]}[ \\t]*(?=\\n|$)`).exec(rest);
      const all = end ? rest.slice(0, end.index + end[0].length) : rest;
      const [open, ...body] = all.split('\n');
      put(open!, 'op');
      for (const l of body) lines.push({ toks: [{ t: l, c: 'str' }] });
      i += all.length;
    } else if ((m = /^(?:\d|&)?>{1,2}(?:&\d|\s*[^\s;|&()]+)|^<\s*[^\s;|&()<]+/.exec(rest))) {
      put(m[0], 'dim');
      i += m[0].length;
    } else if ((m = /^(&&|\|\||;;|;|\|&?|&)/.exec(rest))) {
      const op = m[1]!;
      i += op.length;
      first = true;
      if (inside || loop || op === ';;' || op === '&') put(op, 'op');
      else if (op === ';') { put(op, 'op'); next(); }
      else if (op[0] === '|' && op !== '||') { if (long) next(1); put(op, 'op'); }
      else { next(); put(op, 'op'); }
    } else if (/^\$?\(/.test(rest) || /^[{(]\s/.test(rest)) {
      const t = rest[0] === '$' ? '$(' : rest[0]!;
      put(t, 'op');
      i += t.length;
      inside++;
      first = true;
    } else if (rest[0] === ')' || (rest[0] === '}' && inside)) {
      put(rest[0], 'op');
      i++;
      inside = Math.max(0, inside - 1);
      first = false;
    } else if ((m = /^\$?"(?:\\[\s\S]|[^"\\])*"?|^\$?'[^']*'?/.exec(rest))) {
      quoted(m[0]).forEach((t) => put(t.t, t.c));
      i += m[0].length;
      first = false;
    } else if ((m = /^\$(?:\{[^}]*\}|\w+|[?!#@*$])/.exec(rest))) {
      put(m[0], 'var');
      i += m[0].length;
      first = false;
    } else if (first && (m = /^\w+=(?=\S?)/.exec(rest))) {
      put(m[0], 'var');
      i += m[0].length;
      const v = /^[^\s"'$;|&]+/.exec(s.slice(i));
      if (v) { put(v[0]); i += v[0].length; }
    } else if (rest[0] === '#' && (i === 0 || /\s/.test(s[i - 1]!))) {
      const t = /^[^\n]*/.exec(rest)![0];
      put(t, 'dim');
      i += t.length;
    } else {
      const w = /^(?:\\[\s\S]|[^\s"'$;|&()<>\\])+/.exec(rest)?.[0] ?? rest[0]!;
      i += w.length;
      if (first && /^(for|while|until|if|case)$/.test(w)) loop++;
      if (first && /^(done|fi|esac)$/.test(w)) loop = Math.max(0, loop - 1);
      const joins: boolean = first && /^(for|while|until|if|case|do|then|else|elif|done|fi|esac|time|sudo|!)$/.test(w);
      put(w, joins ? 'kw' : first ? 'cmd' : /^-/.test(w) ? 'flag' : /^\d+$/.test(w) ? 'num' : /^(~|\.{0,2}\/|[A-Za-z]:[\\/])|\w\/\w/.test(w) ? 'path' : undefined);
      first = joins && !/^(for|case)$/.test(w);
    }
  }
  next();
  if (lines.length > 1 && !lines.at(-1)!.toks.length) lines.pop();
  return lines;
}

// A line of code, coloured lightly: it's there to be read, not checked.
export function codeToks(line: string, ext = ''): Tok[] {
  if (/^(md|txt|log|csv)$/.test(ext) || line.length > 2000) return [{ t: line }];
  const hash = /^(py|sh|bash|ya?ml|toml|rb|env|gitignore)$/.test(ext);
  const re = hash ? /(#.*$)|("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?)|(\b\d[\w.]*\b)|(\b[A-Za-z_]\w*\b)/g
    : /((?:^|\s)\/\/.*$|\/\*.*?(?:\*\/|$)|^\s*\*(?:\s.*)?$)|("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`(?:\\.|[^`\\])*`?)|(\b\d[\w.]*\b)|(\b[A-Za-z_]\w*\b)/g;
  const out: Tok[] = [];
  let at = 0;
  for (const m of line.matchAll(re)) {
    const c: Kind | undefined = m[1] ? 'dim' : m[2] ? 'str' : m[3] ? 'num' : CODE.test(m[4]!) || (ext === 'sql' && SQL.test(m[4]!)) ? 'kw' : undefined;
    if (!c) continue;
    if (m.index > at) out.push({ t: line.slice(at, m.index) });
    out.push({ t: m[0], c });
    at = m.index + m[0].length;
  }
  if (at < line.length || !out.length) out.push({ t: line.slice(at) });
  return out;
}

// JSON on lines of its own, however much of it there is: one that was cut short still reads.
export function jsonLines(text: string): CodeLine[] {
  const toks = text.match(/"(?:\\[\s\S]|[^"\\])*"?|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  const lines: CodeLine[] = [{ toks: [] }];
  const put = (t: string, c?: Kind) => void lines.at(-1)!.toks.push(c ? { t, c } : { t });
  let deep = 0;
  const next = () => lines.push({ toks: [], deep });
  toks.forEach((t, i) => {
    const then = toks[i + 1];
    if (t === '{' || t === '[') {
      put(t, 'op');
      if (then !== '}' && then !== ']') { deep++; next(); }
    } else if (t === '}' || t === ']') {
      if (!/^[{[]$/.test(toks[i - 1] ?? '')) { deep = Math.max(0, deep - 1); next(); }
      put(t, 'op');
    } else if (t === ',') { put(t, 'op'); next(); }
    else if (t === ':') put(': ', 'op');
    else put(t, t[0] === '"' ? (then === ':' ? 'key' : 'str') : /^-?\d/.test(t) ? 'num' : 'kw');
  });
  return lines.filter((l) => l.toks.length);
}
const isJson = (s: string) => /^\s*(\{\s*("|\}|$)|\[\s*(["{[]|\]\s*$|-?\d+\s*[,\]]\s*(-?\d|$)))/.test(s);

const extOf = (path: unknown) => /\.(\w+)$/.exec(String(path ?? ''))?.[1]?.toLowerCase() ?? '';
export const shortPath = (p: string) => p.replace(/\\/g, '/').replace(/^(?:[A-Za-z]:|\/[a-z])\/Users\/[^/]+/, '~').replace(/^~\/\.buzz\/REPOS\//, '');

// What an edit took out and put in; the lines both have at either end are left out.
export function editLines(before: string, after: string, ext = ''): CodeLine[] {
  const a = clean(before).split('\n'), b = clean(after).split('\n');
  let top = 0, end = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const near = top > 0 ? [{ toks: codeToks(a[top - 1]!, ext) }] : [];
  const under = end > 0 ? [{ toks: codeToks(a[a.length - end]!, ext) }] : [];
  return [
    ...near,
    ...a.slice(top, a.length - end).map((l): CodeLine => ({ mark: '-', toks: codeToks(l, ext) })),
    ...b.slice(top, b.length - end).map((l): CodeLine => ({ mark: '+', toks: codeToks(l, ext) })),
    ...under,
  ];
}

// What was run, as it's shown.
export function askOf(name: string, args: Record<string, unknown> | undefined, what: string): Ask {
  const a = args ?? {};
  const path = shortPath(String(a.path ?? what));
  if (name === 'bash') return { tag: 'run', block: { kind: 'code', lines: shellLines(String(a.command ?? what)) } };
  if (name === 'read') {
    const from = Number(a.offset) || 0, many = Number(a.limit) || 0;
    return { tag: 'read', title: path, note: from || many ? `lines ${from || 1}${many ? `–${(from || 1) + many - 1}` : ' on'}` : undefined };
  }
  if (name === 'write') return { tag: 'write', title: path, ...(a.content != null ? { block: { kind: 'code', lines: clean(String(a.content)).split('\n').map((l) => ({ mark: '+', toks: codeToks(l, extOf(path)) })) } } : {}) };
  if (name === 'edit') return { tag: 'edit', title: path, ...(a.old_text != null ? { block: { kind: 'code', lines: editLines(String(a.old_text), String(a.new_text ?? ''), extOf(path)) } } : {}) };
  if (name === 'web_search' || name === 'treg_search') return { tag: name === 'web_search' ? 'web' : 'treg', title: String(a.query ?? what) };
  if (name === 'web_read') return { tag: 'page', title: String(a.url ?? what) };
  if (!args) return { tag: name.replace(/_/g, ' '), title: what };
  const { server, tool, arguments: given, ...rest } = a;
  delete rest.about; // said over it already
  const more = /^mcp_/.test(name) ? given ?? (Object.keys(rest).length ? rest : undefined) : rest;
  const said = more && typeof more === 'object' && Object.keys(more).length ? JSON.stringify(more) : '';
  const lines = !said ? [] : said.length <= 60 ? [{ toks: jsonLines(said).flatMap((l) => l.toks) }] : jsonLines(said);
  return {
    tag: /^mcp_/.test(name) ? String(server ?? 'mcp') : name.replace(/_/g, ' '),
    title: /^mcp_/.test(name) ? (tool ? String(tool) : 'its tools') : undefined,
    ...(lines.length ? { block: { kind: 'code', lines } } : {}),
  };
}

const LS = /^[-dl][rwxsStT-]{9}\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s+(\w{3}\s+\d+\s+[\d:]+)\s+(.+)$/;
export const sizeOf = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(1)} GB`);
const ITEM = /^\s*(?:[-*•]\s+|(\[[#A-Z]?[\w.]{1,10}\]|#\d+)\s+)(.*)$/;
const enough = (ls: string[], re: RegExp) => ls.length > 1 && ls.filter((l) => re.test(l)).length >= ls.length * 0.8;

function listOf(ls: string[]): Block {
  const items: { tag?: string; name?: string; text: string }[] = [];
  for (const l of ls) {
    const m = ITEM.exec(l);
    if (!m) { // goes on with the one above
      if (items.length) items.at(-1)!.text += ` ${l.trim()}`;
      else items.push({ text: l });
      continue;
    }
    const named = !m[1] && /^([\w.@/-]{2,40}):\s+(.+)$/.exec(m[2]!);
    items.push(named ? { name: named[1], text: named[2]! } : { ...(m[1] ? { tag: m[1].replace(/^\[|\]$/g, '') } : {}), text: m[2]! });
  }
  return { kind: 'list', items };
}

// One stretch of plain output, as what it looks like.
function section(ls: string[], shell: boolean): Block[] {
  while (ls.length && !ls[0]!.trim()) ls = ls.slice(1);
  while (ls.length && !ls.at(-1)!.trim()) ls = ls.slice(0, -1);
  if (!ls.length) return [];
  const all = ls.join('\n');
  if (isJson(all)) return [{ kind: 'code', lines: jsonLines(all) }];
  // One JSON object a line.
  if (ls.length > 1 && ls.every((l) => isJson(l))) return [{ kind: 'code', lines: ls.flatMap(jsonLines) }];
  const files = ls.map((l) => LS.exec(l));
  const listed = files.filter(Boolean).length;
  if (listed && listed + (/^total \d+/.test(ls[0]!) ? 1 : 0) >= ls.length * 0.5) {
    return [
      { kind: 'rows', cells: files.flatMap((f) => (f ? [[shortPath(f[3]!), sizeOf(Number(f[1])), f[2]!.replace(/\s+/g, ' ')]] : [])) },
      ...section(ls.filter((l, i) => !files[i] && !/^total \d+/.test(l)), shell),
    ];
  }
  for (const by of ['|', '\t']) {
    const n = ls[0]!.split(by).length;
    if (n > 1 && n < 12 && ls.every((l) => l.split(by).length === n)) return [{ kind: 'rows', cells: ls.map((l) => l.split(by).map((c) => c.trim())) }];
  }
  // A list, with a line over it saying what it is or without.
  if (!ITEM.test(ls[0]!) && ITEM.test(ls[1] ?? '') && ls.length > 2 && enough(ls.slice(1), ITEM)) return [{ kind: 'text', lines: [ls[0]!] }, listOf(ls.slice(1))];
  if (enough(ls, ITEM)) return [listOf(ls)];
  if (!shell) return [{ kind: 'text', lines: ls }];
  return [{ kind: 'code', lines: ls.map((l) => {
    const hit = /^((?:[A-Za-z]:)?[^\s:]*[./][^\s:]*):(\d+)([:-])(.*)$/.exec(l); // what grep found, and where
    if (hit) return { toks: [{ t: shortPath(hit[1]!), c: 'path' }, { t: `:${hit[2]}${hit[3]}`, c: 'num' }, { t: ` ${hit[4]!.trim()}` }] };
    if (/^(~|\.{0,2}\/|[A-Za-z]:[\\/])\S+$/.test(l)) return { toks: [{ t: shortPath(l), c: 'path' }] };
    return { toks: [{ t: l }] };
  }) }];
}

// What came back, as it's shown.
export function gotOf(name: string, args: Record<string, unknown> | undefined, result: string): Block[] {
  const all = clean(result).replace(/\s+$/, '');
  if (!all.trim()) return [];
  if (/^(not run|not sent|not allowed|refused|failed|error)\b/i.test(all)) return [{ kind: 'code', bad: true, lines: all.split('\n').map((l) => ({ toks: [{ t: l }] })) }];
  if (name === 'read' && /^\d+\t/.test(all)) {
    const ext = extOf(args?.path);
    return [{ kind: 'code', lines: all.split('\n').map((l) => { const m = /^(\d+)\t(.*)$/.exec(l); return m ? { n: m[1], toks: codeToks(m[2]!, ext) } : { toks: [{ t: l, c: 'dim' }] }; }) }];
  }
  const [out, ...err] = all.split(/(?:^|\n)\[stderr\] ?/);
  const wrong: Block[] = err.length ? [{ kind: 'code', bad: true, lines: err.join('\n').trim().split('\n').map((l) => ({ toks: [{ t: l }] })) }] : [];
  const ls = out!.split('\n');
  if (/^(diff --git |@@ )/m.test(out!)) {
    return [{ kind: 'code', lines: ls.map((l): CodeLine => (
      /^(@@|diff |index |\+\+\+ |--- )/.test(l) ? { mark: '@', toks: [{ t: l, c: 'dim' }] }
        : l[0] === '+' || l[0] === '-' ? { mark: l[0], toks: codeToks(l.slice(1)) } : { toks: codeToks(l.replace(/^ /, '')) })) }, ...wrong];
  }
  const blocks: Block[] = [];
  let run: string[] = [];
  const shell = name === 'bash';
  const flush = () => { blocks.push(...section(run, shell)); run = []; };
  if (isJson(out!)) blocks.push({ kind: 'code', lines: jsonLines(out!) });
  else {
    for (const l of ls) {
      const h = /^\s*(?:-{3,}|={2,})\s*(.*?)\s*(?:-{3,}|={2,})?\s*$/.exec(l) ?? /^#{1,4}\s+(.+)$/.exec(shell ? '' : l);
      if (h) { flush(); blocks.push({ kind: 'head', text: h[1]!.replace(/:$/, '') }); } else run.push(l);
    }
    flush();
  }
  return [...blocks, ...wrong];
}

// How long it is, to know how much of it is out of sight.
export const linesIn = (bs: Block[]): number => bs.reduce((n, b) => n + (b.kind === 'code' || b.kind === 'text' ? b.lines.length : b.kind === 'rows' ? b.cells.length : b.kind === 'list' ? b.items.length : 0), 0);
// The first so many lines of it.
export function peek(bs: Block[], most: number): Block[] {
  const out: Block[] = [];
  let left = most;
  for (const b of bs) {
    if (left <= 0) break;
    if (b.kind === 'head') { out.push(b); continue; }
    out.push(b.kind === 'rows' ? { ...b, cells: b.cells.slice(0, left) } : b.kind === 'list' ? { ...b, items: b.items.slice(0, left) } : b.kind === 'code' ? { ...b, lines: b.lines.slice(0, left) } : { ...b, lines: b.lines.slice(0, left) });
    left -= linesIn([b]);
  }
  while (out.at(-1)?.kind === 'head') out.pop();
  return out;
}
