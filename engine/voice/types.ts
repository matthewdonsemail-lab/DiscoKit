// The voice module's shapes: the clips a voice is cloned from, deliveries, the Inworld pool,
// Pocket's timings, and LifeVoice, the object createLifeVoice hands the game.

// One of a skill's original lines that has a recorded clip, offered as a reference.
export type VoiceRef = { clip: string; text: string };

// How a skill is performed: an Inworld direction that opens the line, and its speaking rate.
export type Delivery = { how: string; rate: number };

// A clip as 24 kHz mono WAV, and how long it runs.
export type ClipWav = { bytes: Buffer; seconds: number };

// How much clip audio to gather for a clone: stop past `least` seconds, never over `most`,
// at most `clips` clips.
export type SampleLimits = { least: number; most: number; clips: number };
export type Sample = { clip: string; text: string; bytes: Buffer };
export type Samples = { samples: Sample[]; seconds: number };

// The skills that keep an Inworld voice (data/voice/pool.json).
export type PoolEntry = { voiceId: string; clips: string[]; seconds: number; used: number };
export type VoicePool = Record<string, PoolEntry>;

// How long a Pocket line waited, was spoken and was converted (ms).
export type LineTimes = { waited: number; load: number; first: number; speak: number; convert: number };

// A reverb space for the mastering chain.
export type SpaceName = 'room' | 'inner';
export type Space = { seconds: number; decay: number; top: number; predelay: number; mix: number };

// Where the voice keeps its files, under data/voice/.
export type VoicePaths = {
  dir: string;
  clipsDir: string;
  linesDir: string;
  poolFile: string;
  logFile: string;
  pocketDir: string;
  irDir: string;
};

export type VoiceLog = (msg: string) => void;

// An error that carries an HTTP status (Inworld's answers).
export type StatusError = Error & { status?: number };

// The bits of a Connect-style request and response that serve() uses.
export type ServeRequest = { url?: string };
export type ServeResponse = { setHeader(name: string, value: string): unknown; end(body: Buffer): unknown };

export type LifeVoice = {
  // The clip for a line of the game, by its text as disco.db has it (and who says it).
  clipFor(text: unknown, who?: string | null): string | null;
  // Speak a new line; resolves to the URL the page plays it from (/api/voice/<file>.mp3).
  // started: it can be played from there already, while the rest is made (live.ts).
  // wanted: asked when its turn comes; false, and it isn't made (it rejects).
  speak(skill: string, text: string, refs: VoiceRef[], how?: string | null, started?: (url: string) => void, wanted?: () => boolean): Promise<string>;
  // A turn has begun and will speak: get the voice ready meanwhile.
  prepare(): void;
  // Serves the spoken lines at /api/voice/<file>.mp3.
  serve(req: ServeRequest, res: ServeResponse, next: () => void): void;
  // A spoken line's file on disk, by its name (<16 hex>.mp3), or null.
  fileOf(name: string): string | null;
  // A line being made now: its sound so far and then the rest, or null; and once it's made.
  liveOf(name: string): ReadableStream<Uint8Array> | null;
  settled(name: string): Promise<void>;
  log: VoiceLog;
  // A voice already cloned, to lend to a thought.
  lend(prefer?: string[], only?: string[] | null): string | null;
  // Clone a skill's Pocket voice ahead of time; the .safetensors path, or null.
  warm(skill: string, refs: VoiceRef[]): Promise<string | null>;
  timesOf(url: string): LineTimes | null;
};
