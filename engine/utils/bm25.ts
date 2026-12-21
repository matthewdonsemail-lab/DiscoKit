// bm25 over tokenized documents: returns a scorer for a tokenized query, one score per document.

export function bm25(docs: string[][]): (query: string[]) => number[] {
  const N = docs.length;
  const avg = docs.reduce((s, d) => s + d.length, 0) / Math.max(N, 1);
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
  return (query) => {
    const q = [...new Set(query)];
    return docs.map((d) => {
      const tf = new Map<string, number>();
      for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1);
      let s = 0;
      for (const w of q) {
        const f = tf.get(w);
        if (!f) continue;
        const n = df.get(w) ?? 0;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        s += (idf * f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.length / avg)));
      }
      return s;
    });
  };
}
