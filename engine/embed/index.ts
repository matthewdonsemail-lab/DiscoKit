// Meaning, locally: the MiniLM sentence model log already keeps on this machine
// (~/.logCli/models/hf/Xenova/all-MiniLM-L6-v2), run in-process with transformers.js.
// No network, no cost. Lines are embedded once and kept on disk (data/embeddings/), so a
// turn only embeds what was just said.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { sha1 } from '../utils/hash.ts';

const MODEL_DIR = resolve(homedir(), '.logCli/models/hf/Xenova/all-MiniLM-L6-v2');
const DIMS = 384;
// Four threads, asleep while they wait: ONNX Runtime's default is one per core, spinning, which
// takes nearly three times the CPU to be 9% faster (research/engine/embed/embed.md).
const SESSION = { intraOpNumThreads: 4, extra: { session: { intra_op: { allow_spinning: '0' } } } };

type Extractor = (texts: string[], opts: { pooling: 'mean'; normalize: boolean }) => Promise<{ data: Float32Array }>;

// An index of texts: how close each is to a query vector.
export interface EmbeddingIndex {
  size: number;
  scores(q: Float32Array): Float32Array;
}

let model: Promise<Extractor> | null = null;
async function embedder(): Promise<Extractor> {
  if (model) return model;
  const loading = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowRemoteModels = false;
    env.localModelPath = `${MODEL_DIR.replace(/\\/g, '/')}/`;
    const rev = readdirSync(MODEL_DIR, { withFileTypes: true }).find((d) => d.isDirectory())?.name;
    if (!rev) throw new Error(`no MiniLM in ${MODEL_DIR} (log models --fetch puts it there)`);
    return (await pipeline('feature-extraction', rev, { dtype: 'q8', session_options: SESSION })) as unknown as Extractor;
  })();
  model = loading;
  loading.catch(() => (model = null));
  return loading;
}

// Unit vectors for some texts, 64 at a time.
export async function embed(texts: string[]): Promise<Float32Array> {
  const f = await embedder();
  const out = new Float32Array(texts.length * DIMS);
  for (let i = 0; i < texts.length; i += 64) {
    const batch = texts.slice(i, i + 64).map((t) => String(t ?? '').slice(0, 1000) || ' ');
    const r = await f(batch, { pooling: 'mean', normalize: true });
    out.set(r.data, i * DIMS);
  }
  return out;
}

// An index of texts, embedded once and kept on disk under a name and the texts' hash.
export async function indexOf(repo: string, name: string, texts: string[]): Promise<EmbeddingIndex> {
  const dir = resolve(repo, 'data/embeddings');
  mkdirSync(dir, { recursive: true });
  const hash = sha1(texts.join('\u0001'), 12);
  const file = resolve(dir, `${name}-${hash}.f32`);
  let vectors: Float32Array;
  if (existsSync(file)) {
    const buf = readFileSync(file);
    vectors = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  } else {
    const started = Date.now();
    vectors = await embed(texts);
    writeFileSync(file, Buffer.from(vectors.buffer));
    console.log(`[life] embedded ${texts.length.toLocaleString()} ${name} lines with MiniLM in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
  return {
    size: texts.length,
    // Cosine similarity of every text to a query vector (both unit length).
    scores(q) {
      const s = new Float32Array(texts.length);
      for (let i = 0; i < texts.length; i++) {
        let d = 0;
        const o = i * DIMS;
        for (let k = 0; k < DIMS; k++) d += vectors[o + k] * q[k];
        s[i] = d;
      }
      return s;
    },
  };
}
