import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BELIEFS, dealBeliefs } from '../constants/beliefs.ts';
import { beliefsForPlan, beliefsIn, politics } from './politics.ts';
import { loadBits } from '../cast/bits.ts';

test('two different believers two turns in three, and every one of them within twelve turns', () => {
  for (let seed = 0; seed < 200; seed++) {
    const seen = new Set<string>();
    for (let n = 0; n < 12; n++) {
      const dealt = dealBeliefs(seed, n);
      assert.equal(dealt.length, n % 3 === 2 ? 0 : 2);
      if (dealt.length) assert.notEqual(dealt[0]!.id, dealt[1]!.id);
      dealt.forEach((b) => seen.add(b.id));
    }
    assert.equal(seen.size, BELIEFS.length);
  }
});

test('the plan takes up a believer only if it was dealt, named, and its skill speaks', () => {
  const [communism, market] = [BELIEFS[0]!, BELIEFS[1]!];
  const plan = '## THE POLITICS\n\nCommunism: the free trial is stolen labour\n\n## WHO SPEAKS\n\nRhetoric';
  assert.deepEqual(beliefsIn(plan, [communism, market], ['rhetoric', 'savoirfaire']).map((b) => b.id), ['communism']);
  assert.deepEqual(beliefsIn(plan, [market], ['rhetoric']), []);
  assert.deepEqual(beliefsIn(plan, [communism], ['logic']), []);
  assert.deepEqual(beliefsIn('THE POLITICS: none, no communism here', [communism], ['rhetoric']), []);
  assert.deepEqual(beliefsIn(null, [communism], ['rhetoric']), []);
});

test('no believers, nothing said about them', () => {
  assert.equal(beliefsForPlan([]), '');
  assert.equal(politics([], {}), '');
  assert.match(politics([BELIEFS[0]!], { communism: ['RHETORIC: Hey, psst...'] }), /psst/);
});

test('every believer is a real skill, and every line it points at is in the game', { skip: !existsSync('data/disco-api/disco.db') }, () => {
  const skills = new Map((JSON.parse(readFileSync('discoelysiumgame/skills/index.json', 'utf8')) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
  const bits = loadBits('data/disco-api/disco.db');
  for (const b of BELIEFS) {
    assert.equal(skills.get(b.skill.id), b.skill.name);
    const from = [...b.from, ...b.people];
    from.forEach(([, ids], i) => assert.equal(bits[b.id]![i]!.split('\n').length, ids.length, `${b.id} ${i}`));
  }
});
