"""Discover the Thought Cabinet's thoughts from your own messages, the way the skills are paired.

1. Each thought's own words: its problem text (the game's, from thoughts.json) and every
   voice line that names it.
2. Semantic search: each of those goes through log-cli's search (`log search`, keyword and
   meaning fused, the same search the game runs each turn), keeping chunks where you speak.
3. GLiNER 2.5 reads both sides of every candidate pair and labels the situation
   (pairSkills.py's SITUATIONS); a pair is kept when both land on the same one.
4. A thought is discovered when it has kept pairs; its strongest pairs are the evidence.

Writes data/thoughts-discovered.json, which lifeThoughts.js serves to the Thought Cabinet.

Run:  C:/Python312/python.exe scripts/pairThoughts.py [--per-query 6] [--keep 4]
"""

import argparse
import json
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pairSkills import EXCLUDE, ME, SITUATIONS, label, split_lines  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
THOUGHTS = ROOT / "discoelysiumgame/data/thoughts.json"
OUT = ROOT / "data/thoughts-discovered.json"
RAW = ROOT / "data/thought-pairs-raw.json"  # every candidate pair and both labels, to re-threshold without rerunning
MIN_CONF = 0.30  # GLiNER's confidence on both sides (it runs low: most agreeing pairs are 0.2-0.35)
MIN_PAIRS = 2  # pairs a thought needs to be discovered
LOG = os.environ.get("LOG_CLI", str(Path.home() / ".bun/bin/log.exe"))


def sentences(text, n):
    parts = re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", text or "").strip())
    return " ".join(parts[:n])


def queries(t):
    """A thought's own words: its problem's opening, and each line that names it."""
    out = [sentences(t.get("problem"), 2)]
    out += [l["text"] for l in t.get("lines") or [] if len(l.get("text") or "") > 20][:4]
    return [q for q in out if q and not EXCLUDE.search(q)]


def search(q, limit):
    r = subprocess.run([LOG, "search", q[:400], "--limit", str(limit), "--json"], capture_output=True, text=True, encoding="utf-8", timeout=180)
    try:
        return json.loads(r.stdout).get("hits") or []
    except json.JSONDecodeError:
        return []


def mine(text):
    """Your own lines in a chunk, without the ones you pasted (links, errors, code)."""
    out = []
    for l in split_lines(text):
        t = re.sub(r"<@!?\d+>|<#\d+>|<:\w+:\d+>", "", l["text"]).strip()
        if l["who"] != "You" or len(t) < 4 or t.startswith(">") or re.search(r"https?://|could not open:|Error:|Traceback|```", t):
            continue
        out.append(t)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-query", type=int, default=6, help="search hits read per query")
    ap.add_argument("--keep", type=int, default=4, help="pairs kept per thought as evidence")
    ap.add_argument("--from-raw", action="store_true", help="re-threshold the cached pairs, no search or GLiNER")
    args = ap.parse_args()

    thoughts = json.loads(THOUGHTS.read_text(encoding="utf-8"))
    if args.from_raw:
        raw = json.loads(RAW.read_text(encoding="utf-8"))
        return finish(thoughts, raw, [tuple(l) for r in raw for l in r["labels"]], args.keep)
    jobs = [(t, q) for t in thoughts for q in queries(t)]
    print(f"{len(thoughts)} thoughts, {len(jobs)} queries through log search", flush=True)
    started = time.perf_counter()
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda j: search(j[1], args.per_query), jobs))
    print(f"  searched in {time.perf_counter() - started:.0f}s", flush=True)

    # Candidate pairs: the thought's words on one side, what you said on the other.
    cands, seen = [], set()
    for (t, q), hits in zip(jobs, results):
        for h in hits:
            c = h["chunk"]
            said = mine(c.get("text"))
            # Something you actually said: a sentence, not a reaction.
            if len(" ".join(said)) < 30 or len(" ".join(said).split()) < 6:
                said = []
            if not said or EXCLUDE.search(c.get("text") or "") or (t["id"], c["id"]) in seen:
                continue
            seen.add((t["id"], c["id"]))
            cands.append({"thought": t["id"], "query": q, "score": h.get("score") or 0, "chunk": c, "said": said})
    print(f"  {len(cands)} candidate pairs go to GLiNER", flush=True)

    texts = []
    for c in cands:
        texts += [c["query"], " ".join(c["said"])]
    labels = label(texts)
    RAW.write_text(json.dumps([{**{k: c[k] for k in ("thought", "query", "score", "said")}, "chunk": c["chunk"], "labels": labels[2 * n : 2 * n + 2]} for n, c in enumerate(cands)], ensure_ascii=False), encoding="utf-8")

    return finish(thoughts, cands, labels, args.keep)


def finish(thoughts, cands, labels, keep):
    found = {t["id"]: [] for t in thoughts}
    for n, c in enumerate(cands):
        (thought_label, tconf), (my_label, mconf) = labels[2 * n], labels[2 * n + 1]
        if thought_label != my_label or thought_label == "chit-chat" or min(tconf, mconf) < MIN_CONF:
            continue
        ch = c["chunk"]
        found[c["thought"]].append(
            {
                "situation": thought_label,
                "confidence": round(min(tconf, mconf), 3),
                "score": round(c["score"], 3),
                "thought": c["query"],
                "text": " / ".join(c["said"])[:300],
                "at": (ch.get("at") or "")[:10],
                "platform": ch.get("platform"),
                "with": ch.get("with") or [],
            }
        )

    result = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "method": "log search + GLiNER situation pairing", "thoughts": {}}
    for t in thoughts:
        pairs = sorted(found[t["id"]], key=lambda p: (p["confidence"] * p["score"]), reverse=True)
        result["thoughts"][t["id"]] = {
            "discovered": len(pairs) >= MIN_PAIRS,
            "pairs": len(pairs),
            "strength": round(sum(p["confidence"] * p["score"] for p in pairs), 3),
            "situations": sorted({p["situation"] for p in pairs}),
            "evidence": pairs[:keep],
        }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")
    d = [(k, v) for k, v in result["thoughts"].items() if v["discovered"]]
    print(f"\n{len(d)} of {len(thoughts)} thoughts discovered")
    for k, v in sorted(d, key=lambda x: -x[1]["strength"]):
        print(f"  {k:28} {v['pairs']:3} pairs  {', '.join(v['situations'])}  | {v['evidence'][0]['text'][:70]}")
    print(f"  {OUT}")


sys.stdout.reconfigure(encoding="utf-8")

if __name__ == "__main__":
    sys.exit(main())
