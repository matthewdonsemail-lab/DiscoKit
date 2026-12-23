// Background music: the songs in data/music, or in the one folder of it picked in Settings,
// one after another, round and round, in the queue you arrange (queue.ts). It plays through
// its own bus in audio.ts (the Music slider), which dips while a line is spoken.
// Where you were, and whether you'd paused it, is kept in the browser.
import { musicBus, soundReady } from './audio';
import { arrange, move, playNext, shuffle, type Changed } from './queue';
import type { Tags } from '~/server/musicTags';

export type Song = { file: string; title: string; artist: string; cover: string }; // cover: its picture's address, or ''
// folder: the one picked ('': all of it); all: every song there is; tags: what each says about itself; songs: the queue; changed: it isn't the folder's own order any more.
type Music = { folder: string; folders: string[]; all: string[]; tags: Record<string, Tags>; songs: Song[]; at: number; changed: boolean; playing: boolean; loaded: boolean; missing: boolean }; // missing: the folder couldn't be read

// What the file says about itself, or else its name: "Artist - Title.mp3", without the leftovers downloads put in names.
export function songOf(file: string, tags?: Tags): Song {
  const cover = tags?.cover ? `/api/music?cover=${encodeURIComponent(file)}&v=${tags.cover}` : '';
  if (tags?.title) return { file, title: tags.title, artist: tags.artist, cover };
  const name = file
    .split('/').pop()!
    .replace(/\.[^.]+$/, '')
    .replace(/\s*\[[\w-]{11}\]$/, '')
    .replace(/\s*[([](?:official|lyrics?|audio|video|visuali[sz]er|hd|hq|4k)\b[^)\]]*[)\]]/gi, '')
    .replaceAll('_', ' ')
    .replace(/^\d{1,3}(?:\.\s*|\s+-\s+)(?=\S)/, '')
    .trim();
  const [first, ...rest] = name.split(/\s+[-–—]\s+/);
  return rest.length ? { file, artist: tags?.artist || first, title: rest.join(' - '), cover } : { file, artist: tags?.artist ?? '', title: name || file, cover };
}

let state: Music = { folder: '', folders: [], all: [], tags: {}, songs: [], at: 0, changed: false, playing: false, loaded: false, missing: false };
const watching = new Set<() => void>();
const set = (s: Partial<Music>) => { state = { ...state, ...s }; watching.forEach((f) => f()); };
export const musicState = () => state;
export const watchMusic = (f: () => void) => { watching.add(f); return () => void watching.delete(f); };

const KEY = 'lifeMusic';
type Saved = { folder?: string; file?: string; time?: number; paused?: boolean };
const saved = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved; } catch { return {}; } };
const save = (s: Saved) => localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...s }));

// The queue as you left it, for each folder.
const QUEUES = 'lifeQueues';
const queues = (): Record<string, Changed> => { try { return JSON.parse(localStorage.getItem(QUEUES) ?? '{}') as Record<string, Changed>; } catch { return {}; } };

let el: HTMLAudioElement | null = null;
let failed = 0; // songs in a row the browser couldn't play

function player(): HTMLAudioElement {
  if (el) return el;
  const a = (el = new Audio());
  a.preload = 'metadata';
  musicBus(a);
  a.addEventListener('playing', () => { failed = 0; set({ playing: true }); });
  a.addEventListener('pause', () => set({ playing: false }));
  a.addEventListener('ended', () => step(1));
  a.addEventListener('error', () => {
    set({ playing: false });
    if (++failed < state.songs.length && !saved().paused) step(1);
  });
  let kept = 0;
  a.addEventListener('timeupdate', () => {
    if (Math.abs(a.currentTime - kept) < 3) return;
    kept = a.currentTime;
    save({ time: kept });
  });
  return a;
}

export const musicAt = () => (el && el.duration > 0 && Number.isFinite(el.duration) ? el.currentTime / el.duration : 0);

export const musicTime = () => ({ time: el?.currentTime ?? 0, length: el && Number.isFinite(el.duration) ? el.duration : 0 });

export function seekMusic(time: number) {
  if (!el || !Number.isFinite(el.duration)) return;
  el.currentTime = Math.max(0, Math.min(el.duration - 0.5, time));
  save({ time: el.currentTime });
}

function put(at: number, time = 0) {
  const a = player();
  a.src = `/api/music?file=${encodeURIComponent(state.songs[at].file)}`;
  if (time) a.addEventListener('loadedmetadata', () => { if (time < a.duration - 5) a.currentTime = time; }, { once: true });
  save({ file: state.songs[at].file, time });
  set({ at });
}

// Browsers hold sound back until a click or a key: until then it waits, and starts with it.
function start() {
  if (!state.songs.length || saved().paused || !soundReady()) return;
  void player().play().catch(() => {});
}

export function step(by: 1 | -1) {
  const n = state.songs.length;
  if (!n) return;
  // Back, a few seconds in, is back to the song's start.
  if (by < 0 && el && el.currentTime > 4) el.currentTime = 0;
  else put((state.at + by + n) % n);
  start();
}

// Pick a song in the queue: it plays, paused or not. The one already on: play, or pause.
export function jumpTo(at: number) {
  if (at === state.at) return toggleMusic();
  failed = 0;
  save({ paused: false });
  put(at);
  start();
}

// The queue in a new order, or with songs taken out. The one playing plays on.
function requeue(files: string[], how: Changed | null) {
  const all = queues();
  if (how) all[state.folder] = how;
  else delete all[state.folder];
  localStorage.setItem(QUEUES, JSON.stringify(all));
  const was = state.songs[state.at]?.file;
  set({ songs: files.map((f) => songOf(f, state.tags[f])), at: Math.max(0, files.indexOf(was)), changed: !!how });
}
const queued = () => state.songs.map((s) => s.file);
const order = (files: string[]) => requeue(files, { ...queues()[state.folder], order: files });
export const moveSong = (from: number, to: number) => order(move(queued(), from, to));
export const nextUp = (file: string) => order(playNext(queued(), file, state.songs[state.at].file));
export const shuffleQueue = () => order(shuffle(queued(), state.songs[state.at].file));
export const resetQueue = () => requeue(songsIn(state.folder), null);
export function takeOut(file: string) {
  if (state.songs.length < 2) return;
  if (state.songs[state.at].file === file) { // on to the next one first
    put((state.at + 1) % state.songs.length);
    start();
  }
  const files = queued().filter((f) => f !== file);
  requeue(files, { order: files, out: [...(queues()[state.folder]?.out ?? []), file] });
}

let woke = 0; // when a click let the sound start

export function toggleMusic() {
  if (state.playing && Date.now() - woke < 700) return; // the click on Play that woke it: it's playing
  if (state.playing) {
    save({ paused: true });
    return el?.pause();
  }
  failed = 0;
  save({ paused: false });
  start();
}

// What's in the folder now. A song you drop in turns up by itself; the one playing plays on.
async function look() {
  const found = await fetch('/api/music', { cache: 'no-store' }).then((r) => (r.ok ? (r.json() as Promise<{ songs: string[]; folders: string[]; tags?: Record<string, Tags> }>) : null)).catch(() => null);
  if (!Array.isArray(found?.songs)) return set({ missing: true });
  const { songs: all, folders, tags = {} } = found;
  if (state.loaded && all.join('\n') === state.all.join('\n') && folders.join('\n') === state.folders.join('\n') && JSON.stringify(tags) === JSON.stringify(state.tags)) return;
  set({ all, folders, tags });
  pick(saved().folder ?? '');
}

export const songsIn = (folder: string) => (folder ? state.all.filter((f) => f.startsWith(`${folder}/`)) : state.all);

// Settings: this folder's songs from now on.
export function pickFolder(folder: string) {
  save({ folder });
  pick(folder);
}

// Only this folder's songs. The one playing plays on if it's in there.
function pick(wanted: string) {
  const folder = state.folders.includes(wanted) ? wanted : ''; // it's gone: all of them
  const how = queues()[folder];
  const files = arrange(songsIn(folder), how);
  const was = state.songs[state.at]?.file;
  const before = state.at;
  set({ folder, songs: files.map((f) => songOf(f, state.tags[f])), at: Math.min(before, Math.max(0, files.length - 1)), changed: !!how, loaded: true });
  if (!files.length) {
    if (el) { el.pause(); el.removeAttribute('src'); }
    return;
  }
  if (was && files.includes(was)) return set({ at: files.indexOf(was) });
  const s = saved();
  const i = was ? -1 : files.indexOf(s.file ?? '');
  put(Math.max(0, i), i >= 0 ? s.time : 0);
  start();
}

export function startMusic(): () => void {
  void look();
  const again = () => { if (!document.hidden) void look(); };
  const unlocked = (e: Event) => { if (!(e as CustomEvent<{ blocked: boolean }>).detail?.blocked) { if (!state.playing) woke = Date.now(); start(); } };
  const timer = setInterval(again, 6000);
  document.addEventListener('visibilitychange', again);
  addEventListener('life:sound', unlocked);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', again);
    removeEventListener('life:sound', unlocked);
    el?.pause();
  };
}
