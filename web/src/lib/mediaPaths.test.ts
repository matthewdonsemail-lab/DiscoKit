import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidates, folders, from, kindOf, named } from './mediaPaths.ts';

const HOME = 'C:\\Users\\0', START = 'C:/Users/0/.buzz/REPOS';
const places = (c: string, r = '') => candidates(c, r, START, HOME).map((x) => x.places[0]);

test('finds the files in a command and its output, and not patterns, links or code', () => {
  assert.deepEqual(named('ffmpeg -i "my clip.mov" -t 5 out/a.mp4 && ls *.png'), ['my clip.mov', 'out/a.mp4']);
  assert.deepEqual(named('find . -iname "*.mp4" -o -iname "*.mov"'), []);
  assert.deepEqual(named('see https://x.com/a/b.jpg and `room/shot-1.jpg`, renders/<name>.mp4'), ['room/shot-1.jpg']);
  assert.deepEqual(named('C:\\Users\\0\\a\\base-vertical.mp4: 9:16 crop'), ['C:\\Users\\0\\a\\base-vertical.mp4']);
  assert.deepEqual(named('a.mp4.part b.mp3x c.PNG.'), ['c.PNG']);
});
test('works each out from where the command stood', () => {
  assert.deepEqual(places('cd ~/clips && cd one && ls', 'base.mp4'), ['C:/Users/0/clips/one/base.mp4']);
  assert.deepEqual(places('ls -la clips/x/', '-rw 1 0 9 Dec 24 07:30 a.png'), [`${START}/clips/x/a.png`]);
  assert.deepEqual(places('ffmpeg -i /c/Users/0/a.mov ../b.wav'), ['C:/Users/0/a.mov', 'C:/Users/0/.buzz/b.wav']);
  assert.equal(candidates('play a.mp3', 'a.mp3 b.mp3', START, HOME).filter((x) => x.asked).length, 1);
  assert.deepEqual(folders('cd "a b" && ls', START, HOME), [START, `${START}/a b`]);
});
test('knows what each is', () => {
  assert.deepEqual(['a.MOV', 'a.gif', 'a.jpeg', 'a.m4a', 'a.ts', 'mp4'].map(kindOf), ['video', 'video', 'image', 'sound', null, null]);
  assert.equal(from('C:/a/b', '../c/./d.png'), 'C:/a/c/d.png');
});
