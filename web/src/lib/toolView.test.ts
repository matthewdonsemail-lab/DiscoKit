import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { askOf, editLines, gotOf, jsonLines, linesIn, peek, shellLines, type Block, type CodeLine } from './toolView.ts';

const flat = (ls: CodeLine[]) => ls.map((l) => l.toks.map((t) => t.t).join(''));
const kinds = (bs: Block[]) => bs.map((b) => (b.kind === 'code' && b.bad ? 'bad' : b.kind));
const kindOf = (ls: CodeLine[], t: string) => ls.flatMap((l) => l.toks).find((x) => x.t === t)?.c;

describe('a command', () => {
  it('is a line for each thing it does, its pipes under it', () => {
    const ls = shellLines('cd ~/a && sqlite3 -readonly life.db "select count(*) from tasks;" 2>/dev/null | head -5; echo "a && b"');
    assert.deepEqual(flat(ls), ['cd ~/a', '&& sqlite3 -readonly life.db "select count(*) from tasks;" 2>/dev/null', '| head -5;', 'echo "a && b"']);
    assert.equal(ls[2]!.deep, 1);
    assert.deepEqual(['cd', 'sqlite3', '-readonly', 'select', '2>/dev/null', '|'].map((t) => kindOf(ls, t)), ['cmd', 'cmd', 'flag', 'kw', 'dim', 'op']);
  });
  it('keeps every character but the spaces', () => {
    const none = (s: string) => s.replace(/\\\n|\s/g, '');
    for (const c of [
      'for f in $(grep -rl "J1\\." data | head -5); do echo "== $f"; grep -o "x[^\\"]*" "$f" | head -3; done; ls',
      "A=1 B=\"x y\" node -e 'a();b()' <in.txt >>out.txt 2>&1 &",
      'cat <<\'EOF\' > f.txt\na && b; c | d\nEOF\necho done',
      'if [ -f x ]; then echo $((1+2)) ${HOME:-no}; fi || true',
      'a \\\n  --b c', "echo 'unclosed", 'find . \\( -name a \\) -exec rm {} \\;', '# only a note\nls', '{ a; b; } && (c; d)',
    ]) assert.equal(none(flat(shellLines(c)).join('')), none(c), c);
  });
  it('leaves loops and heredocs as they were written', () => {
    assert.equal(shellLines('for f in a b; do echo $f; done').length, 1);
    assert.deepEqual(flat(shellLines('cat <<EOF\na && b\nEOF')).slice(1), ['a && b', 'EOF']);
  });
  it('is never stuck, whatever it is given', () => {
    for (const c of ['', ' ', ')', '}', '"', '\\', '$', '`x`', '<', '<<', '&', '|', '<(a)', 'é😭']) assert.ok(Array.isArray(shellLines(c)), c);
  });
});

describe('the other calls', () => {
  it('say what they are and what they are on', () => {
    assert.deepEqual(askOf('read', { path: 'C:\\Users\\0\\.buzz\\REPOS\\log\\a.ts', offset: 10, limit: 5 }, ''), { tag: 'read', title: 'log/a.ts', note: 'lines 10–14' });
    const m = askOf('mcp_call', { server: 'tasks', tool: 'tasks_list', arguments: { status: 'open' }, about: 'x' }, '');
    assert.deepEqual([m.tag, m.title, flat((m.block as { lines: CodeLine[] }).lines)], ['tasks', 'tasks_list', ['{"status": "open"}']]);
    assert.equal(askOf('bash', undefined, 'ls').block!.kind, 'code'); // a turn saved before the arguments were
    assert.equal(askOf('mcp_list', undefined, 'tasks').title, 'tasks');
  });
  it('an edit is what went and what came', () => {
    assert.deepEqual(editLines('a\nb\nc', 'a\nB\nB2\nc').map((l) => (l.mark ?? ' ') + l.toks.map((t) => t.t).join('')), [' a', '-b', '+B', '+B2', ' c']);
    assert.equal(editLines('a', 'a').length, 1);
  });
});

describe('what came back', () => {
  it('is shown as what it is', () => {
    assert.deepEqual(kinds(gotOf('bash', {}, 'cabinet    tasks\r\n---\n1|Kettle|done\r\n2|Lamp|open\n\n[stderr] Error: no such column\r\n  here')), ['code', 'head', 'rows', 'bad']);
    assert.deepEqual(kinds(gotOf('mcp_list', {}, 'tasks: 2 of 2 tools\n- tasks_add: Put it on.\n- tasks_get: Get it.')), ['text', 'list']);
    assert.deepEqual(kinds(gotOf('bash', {}, 'Failed: Command failed: x')), ['bad']);
    assert.deepEqual(gotOf('bash', {}, '  \n'), []);
    const ls = gotOf('bash', {}, 'total 8\n-rw-r--r-- 1 0 197121   24576 Dec 20 13:30 /c/Users/0/.buzz/REPOS/a/b.db\n/c/Users/0/x')[0] as { cells: string[][] };
    assert.deepEqual(ls.cells, [['a/b.db', '24 KB', 'Dec 20 13:30']]);
    assert.deepEqual(kinds(gotOf('mcp_call', {}, `4 open in all.\n${'[J1.1] Split\n'.repeat(6)}`)), ['text', 'list']);
    assert.equal((gotOf('mcp_call', {}, '58 open in all.\n[J1.138] Split\n[J1.137] Send')[1] as { items: { tag: string }[] }).items[0]!.tag, 'J1.138');
  });
  it('a file is its lines, numbered', () => {
    const b = gotOf('read', { path: 'a.ts' }, '7\tconst a = 1; // one\n8\t')[0] as { lines: CodeLine[] };
    assert.deepEqual([b.lines[0]!.n, kindOf(b.lines, 'const'), b.lines.length], ['7', 'kw', 2]);
  });
  it('JSON is laid out, and one cut short still is', () => {
    assert.deepEqual(flat(jsonLines('{"a":[1,{}],"b":"x, y"}')), ['{', '"a": [', '1,', '{}', '],', '"b": "x, y"', '}']);
    assert.ok(jsonLines('[{"a":"unfinis').length > 1);
    assert.deepEqual(kinds(gotOf('bash', {}, '[stderr] warn\n')), ['bad']);
  });
  it('shows a few lines until it is opened', () => {
    const bs = gotOf('bash', {}, 'a\nb\n---\nc\nd\ne');
    assert.equal(linesIn(bs), 5);
    assert.deepEqual(kinds(peek(bs, 2)), ['code']);
    assert.equal(linesIn(peek(bs, 3)), 3);
  });
});
