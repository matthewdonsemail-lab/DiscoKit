// log's voice tool on every draft, and its guide with the work. Made-up people, nothing run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLogGuide, createLogVoice, guideFor, nameOf, passedIn, voicedWork, withGuides } from './logWork.ts';

const PASS = 'log voice: @hatmaker PASS: voice 0.91';
const FAIL = 'log voice: @hatmaker FAIL: voice 0.31\n  the owner never says: spot on';
const RANKED = 'log voice: 3 options for @hatmaker, ranked; 1 pass, send option 2\n  1. PASS 0.88  (option 2) two hats\n  2. fail 0.40  (option 1) PASS this on\n  3. fail 0.20  (option 3) hats';

test('which drafts passed is read from its answer', () => {
  assert.deepEqual(passedIn(PASS, ['a']), ['a']);
  assert.deepEqual(passedIn(FAIL, ['a']), []);
  assert.deepEqual(passedIn(RANKED, ['x', 'two hats', 'z']), ['two hats']);
  assert.deepEqual(passedIn("The voice tool didn't answer: PASS", ['a']), []);
});

test('it is asked one at a time, and remembers what passed', async () => {
  let at = 0, most = 0;
  const args: string[][] = [];
  const v = createLogVoice(async (a) => { args.push(a); most = Math.max(most, ++at); await new Promise((ok) => setTimeout(ok, 5)); at--; return a.includes('good') ? PASS : FAIL; });
  await Promise.all([v.ask({ to: '@hatmaker', text: 'good' }), v.ask({ to: 'hatmaker', text: 'bad' }), v.ask({ to: 'hatmaker' })]);
  assert.equal(most, 1);
  assert.deepEqual(args[0], ['--to', 'hatmaker', '--with', 'hatmaker', '--text', 'good']);
  assert.deepEqual(args[2], ['--to', 'hatmaker', '--with', 'hatmaker'], 'no draft: how he writes to them');
  assert.ok(v.has('Good') && !v.has('bad'));
});

test('a draft on his page has been through it; one it refuses is not offered', async () => {
  const work = '- **Hatmaker** (X, 3 May): two hats. Draft: "yeah two is fine"\n- **@kite** (X): wind. Draft: "Spot on, great question!"\n- the shed is painted\n- say hi to them. Draft: "hi"';
  const v = createLogVoice(async (a) => (a.includes('yeah two is fine') ? PASS : FAIL));
  const lines = (await voicedWork(work, v)).split('\n');
  assert.equal(lines[0], '- **Hatmaker** (X, 3 May): two hats. Draft: "yeah two is fine"');
  assert.match(lines[1]!, /wind\. No reply ready yet: the voice tool says it doesn't sound like you/);
  assert.equal(lines[2], '- the shed is painted');
  assert.match(lines[3]!, /doesn't say who it's for/);
  assert.match(await voicedWork('- **A** (X): b. Draft: "c"', createLogVoice(async () => { throw new Error('down'); })), /couldn't check it/);
});

test('who a draft is for, with its bold or without', () => {
  assert.equal(nameOf('- **Reply to @Hatmaker** (X): a'), 'Hatmaker');
  assert.equal(nameOf('- Olive Grocer (Telegram, 3 May): plums. Draft: "ok: yes"'), 'Olive Grocer');
  assert.equal(nameOf('- plums. Draft: "a: b"'), '');
});

test('the guide comes with the first look at a platform, once, for each voice', async () => {
  const ran: string[] = [];
  const base = async (name: string, args: Record<string, unknown>) => { ran.push(`${name} ${args.useCase ?? ''}`.trim()); return name === 'log_guide' ? 'STEPS' : 'found'; };
  const one = withGuides(base), two = withGuides(base);
  assert.match(await one('messages_with', { platform: 'telegram', who: 'a' }), /telegram\/dmReply[\s\S]*STEPS[\s\S]*found/);
  assert.equal(await one('messages_with', { platform: 'telegram', who: 'b' }), 'found');
  assert.match(await two('messages_with', { platform: 'telegram', who: 'b' }), /STEPS/);
  assert.equal(await one('read', { path: 'a' }), 'found');
  await one('log_guide', { useCase: 'twitter/dmInbox' });
  assert.equal(await one('messages_with', { platform: 'x' }), 'found', 'read already');
});

test('which work has a guide', () => {
  assert.equal(guideFor('bash', { command: 'log twitter dms --json' }), 'twitter/dmInbox');
  assert.equal(guideFor('bash', { command: 'cd a && log discord read --channel b' }), 'discord/channelReply');
  assert.equal(guideFor('bash', { command: 'git log --oneline' }), null);
  assert.equal(guideFor('bash', { command: 'log search "hats"' }), null);
  assert.equal(guideFor('mcp_call', { server: 'log', tool: 'linkedinInbox' }), 'linkedin/network');
  assert.equal(guideFor('mcp_call', { server: 'other', tool: 'twitterDms' }), null);
});

test('a guide is asked for by his words, a job or a topic, without its diagram', async () => {
  const guide = createLogGuide(async (a) => `${JSON.stringify(a.arguments)}\n<!-- stepsDiagram x -->flow<!-- /stepsDiagram -->\nend`);
  assert.equal(await guide({ ask: 'who do i message' }), '{"ask":"who do i message"}\nend');
  assert.match(await guide({}), /Not run/);
});
