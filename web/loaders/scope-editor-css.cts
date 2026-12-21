// Turbopack loader for the skill editor's CSS (skill-editor/src/styles, left untouched):
// scopes every rule to .editor so it styles the character panel and nothing else on the
// game screen. html, body, :root and * become the panel itself; @media blocks are scoped
// inside; @font-face and @keyframes pass through. Its Tailwind 3 directives are dropped
// (this app's Tailwind already makes the utilities), and it all goes in the base layer,
// as Tailwind 3 had it, so the utilities still win.
// It comes out as a small script that adds the styles to the page when the character panel
// loads: as plain CSS, Turbopack would run the editor's own PostCSS (its Tailwind 3) on it.
// Its images and fonts (../content/...) are served from /assets/editor/.
const SCOPE = '.editor';

// What Turbopack's loader runner gives a loader as `this`, as far as this one uses it.
interface LoaderContext {
  resourcePath: string;
}

function scopeSelector(sel: string): string {
  const s = sel.trim();
  if (!s) return s;
  if (s === '*') return `${SCOPE}, ${SCOPE} *`;
  if (s === 'html' || s === 'body' || s === ':root') return SCOPE;
  if (/^(html|body)\b/.test(s)) return s.replace(/^(html|body)\b/, SCOPE);
  if (s.startsWith('::') || s.startsWith(':webkit')) return `${SCOPE} ${s.replace(/^:webkit/, '::-webkit').replace(/^::webkit/, '::-webkit')}`;
  return `${SCOPE} ${s}`;
}

// Walk the rules at one level: scope plain rules, recurse into @media, keep other at-rules.
function scopeBlock(css: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) {
      out += css.slice(i);
      break;
    }
    const prelude = css.slice(i, open);
    // Find the matching close brace.
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    const p = prelude.trim();
    if (/^@media|^@supports/.test(p)) out += `${prelude}{${scopeBlock(body)}}`;
    else if (p.startsWith('@')) out += `${prelude}{${body}}`;
    else out += `${p.split(',').map(scopeSelector).join(', ')} {${body}}`;
    i = j;
  }
  return out;
}

module.exports = function scopeEditorCss(this: LoaderContext, source: string | Buffer): string {
  const css = String(source)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@tailwind\s+[a-z]+\s*;/g, '');
  // @font-face can't sit in a layer block in every engine; keep those at the top.
  const fonts: string[] = [];
  const rest = css.replace(/@font-face\s*{[^}]*}/g, (m) => (fonts.push(m), ''));
  const scoped = `${fonts.join('\n')}\n@layer base {\n${scopeBlock(rest)}\n}\n`.replace(/url\((['"]?)\.\.\/content\//g, 'url($1/assets/editor/');
  return `if (typeof document !== 'undefined') {
  const id = ${JSON.stringify('editor-css-' + this.resourcePath.split(/[\\/]/).pop())};
  if (!document.getElementById(id)) {
    const style = document.createElement('style');
    style.id = id;
    style.textContent = ${JSON.stringify(scoped)};
    document.head.appendChild(style);
  }
}
export {};
`;
};
