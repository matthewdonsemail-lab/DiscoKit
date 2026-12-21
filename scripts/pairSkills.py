"""Pair the 24 skills' real lines from Disco Elysium with situations from your own messages.

1. Game lines: every line each skill speaks, from data/disco-api/disco.db, with the
   conversation it's in and the lines before and after it.
2. BM25: each game line searches your messages through log.db's own FTS5 index
   (searchChunksText, bm25), keeping chunks where you speak.
3. GLiNER 2.5 (CheatingKit's model) reads both sides of every candidate pair and
   labels the situation; a pair is kept when both sides land on the same situation.
4. Each kept pair gets its context: the chunks either side of yours in that chat,
   and the game conversation around the line.

Writes discoelysiumgame/data/pairs.json and PAIRS.md.

Run:  C:/Python312/python.exe scripts/pairSkills.py [--per-skill 12] [--candidates 60]
"""

import argparse
import json
import os
import re
import sqlite3
import sys
import time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME_DB = ROOT / "data/disco-api/disco.db"
LOG_DB = Path(os.environ.get("LOG_DB", Path.home() / ".logCli/log.db"))
GLINER = Path(
    os.environ.get(
        "GLINER_MODEL",
        Path.home() / ".logCli/models/hf/fastino/gliner2.5-small-v1/b5d42bf7dc7d01c40304ae4ed43c2f13c325a75b",
    )
)
OUT_JSON = ROOT / "discoelysiumgame/data/pairs.json"
OUT_MD = ROOT / "PAIRS.md"

def _setting(name):
    """A setting from the repo's .env.local, else the environment (personal, never in the code)."""
    env = ROOT / ".env.local"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            key, _, value = line.partition("=")
            if key.strip() == name and value.strip():
                return value.strip().strip("\"'")
    return os.environ.get(name, "")


# Your own handles in log.db (LIFE_OWNER_HANDLES in .env.local, comma-separated).
ME = tuple(h.strip() for h in _setting("LIFE_OWNER_HANDLES").split(",") if h.strip())

SKILLS = {
    "Intellect": ["Logic", "Encyclopedia", "Rhetoric", "Drama", "Conceptualization", "Visual Calculus"],
    "Psyche": ["Volition", "Inland Empire", "Empathy", "Authority", "Esprit de Corps", "Suggestion"],
    "Physique": ["Endurance", "Pain Threshold", "Physical Instrument", "Electrochemistry", "Shivers", "Half Light"],
    "Motorics": ["Hand/Eye Coordination", "Perception", "Reaction Speed", "Savoir Faire", "Interfacing", "Composure"],
}

# The situations GLiNER sorts both sides into.
SITUATIONS = {
    "money": "money, debt, being broke, paying, prices, getting paid",
    "drugs and drink": "drugs, alcohol, cigarettes, coffee, getting high, hangover",
    "police and the law": "police, cops, the law, arrest, immigration, visas, rules",
    "work and building": "work, a job, building something, a project, code, a business",
    "friends and loyalty": "friends, partners, loyalty, trust, being let down, the team",
    "love and loss": "love, an ex, heartbreak, missing someone, family",
    "stuck and far from home": "being stuck, far from home, wanting to leave, trapped, travel",
    "conflict": "arguing, fighting, threats, insults, being disrespected",
    "the body": "sickness, pain, the body, sleep, food, exhaustion",
    "pride and ego": "pride, ego, showing off, being right, status, winning",
    "the city": "the city, streets, places, the neighbourhood, the weather",
    "ideas and art": "ideas, art, philosophy, politics, the meaning of things",
    "chit-chat": "small talk, greetings, a reaction, a joke, a link",
}

# Kept out of the pairs on both sides.
EXCLUDE = re.compile(
    r"suicid|kill (?:my|your|him|her)self|self[- ]?harm|end (?:it all|my life|your life)|"
    r"shoot (?:my|your)self|hang (?:my|your)self|iron barrel|oblivion|overdos|slit (?:my|your)",
    re.I,
)

STOP = set(
    """a about above after again against all am an and any are as at be because been before being below between both but by
    can could did do does doing down during each few for from further had has have having he her here hers herself him himself
    his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours
    ourselves out over own same she should so some such than that the their theirs them themselves then there these they this
    those through to too under until up very was we were what when where which while who whom why will with would you your
    yours yourself yourselves s t don ll re ve m d really something anything thing things like get got one even also
    still well yes yeah oh okay ok maybe kind little much many way back make made going go know think want let say said""".split()
)


def words(text):
    return [w for w in re.findall(r"[a-z][a-z']+", text.lower()) if w not in STOP and len(w) > 2]


def clean_game(text):
    text = re.sub(r"\[[^\]]*\]", "", text or "")
    text = text.replace("*", "")
    return re.sub(r"\s+", " ", text).strip()


def owner_lines(chunk_text):
    return [l for l in chunk_text.split("\n") if l.startswith(tuple(f"@{h}:" for h in ME))]


def load_game_lines():
    db = sqlite3.connect(GAME_DB)
    actors = {name: id for id, name in db.execute("select id, name from actors")}
    titles = dict(db.execute("select id, title from dialogues"))
    texts = {(c, d): (t, a) for c, d, t, a in db.execute("select conversationid, id, dialoguetext, actor from dentries")}
    names = {id: name for name, id in actors.items()}
    before, after = {}, {}
    for oc, od, dc, dd in db.execute("select originconversationid, origindialogueid, destinationconversationid, destinationdialogueid from dlinks"):
        before.setdefault((dc, dd), (oc, od))
        after.setdefault((oc, od), (dc, dd))

    def said(key):
        t, a = texts.get(key, (None, None))
        t = clean_game(t)
        return {"who": names.get(a, ""), "text": t} if t else None

    lines = []
    for attribute, skills in SKILLS.items():
        for skill in skills:
            ids = [id for name, id in actors.items() if name == skill or (skill == "Perception" and name.startswith("Perception ("))]
            q = f"select conversationid, id, dialoguetext from dentries where actor in ({','.join('?' * len(ids))})"
            for conv, did, raw in db.execute(q, ids):
                text = clean_game(raw)
                if len(words(text)) < 6 or EXCLUDE.search(text):
                    continue
                lines.append(
                    {
                        "skill": skill,
                        "attribute": attribute,
                        "text": text,
                        "conversation": titles.get(conv, ""),
                        "before": said(before.get((conv, did))),
                        "after": said(after.get((conv, did))),
                    }
                )
    return lines


def bm25_candidates(lines, per_line):
    db = sqlite3.connect(f"file:{LOG_DB}?mode=ro", uri=True)
    rows = {}
    out = []
    for i, line in enumerate(lines):
        terms = sorted(set(words(line["text"])), key=len, reverse=True)[:10]
        if len(terms) < 3:
            continue
        match = " OR ".join(f'"{t}"' for t in terms)
        hits = db.execute(
            "select c.rowId, c.platform, c.conversationId, c.withWho, c.place, c.at, c.text, bm25(searchChunksText) as s "
            "from searchChunksText join searchChunks c on c.rowId = searchChunksText.rowid "
            "where searchChunksText match ? order by s limit ?",
            (match, per_line * 4),
        ).fetchall()
        kept = 0
        for rowid, platform, conv, with_who, place, at, text, score in hits:
            mine = owner_lines(text)
            if not mine or EXCLUDE.search(text):
                continue
            # Count the game line's words that turn up in your own lines, not the other person's.
            mine_words = set(words(" ".join(mine)))
            shared = sorted(set(terms) & mine_words)
            if len(shared) < 2:
                continue
            rows[rowid] = (platform, conv, with_who, place, at, text)
            out.append({"line": i, "chunk": rowid, "bm25": -score, "shared": shared})
            kept += 1
            if kept >= per_line:
                break
        if i % 1000 == 0:
            print(f"  bm25 {i}/{len(lines)} lines, {len(out)} candidates", flush=True)
    return out, rows


def context(db, conv, at):
    q = "select at, text from searchChunks where conversationId = ? and at {op} ? order by at {dir} limit 1"
    prev = db.execute(q.format(op="<", dir="desc"), (conv, at)).fetchone()
    nxt = db.execute(q.format(op=">", dir="asc"), (conv, at)).fetchone()
    return (prev[1] if prev else None), (nxt[1] if nxt else None)


def split_lines(text):
    out = []
    for l in (text or "").split("\n"):
        if re.match(r"^\(\d+ more line", l):
            continue
        m = re.match(r"^@([^:]+):\s?(.*)$", l)
        who, said = (m.group(1), m.group(2)) if m else ("", l)
        out.append({"who": "You" if who in ME else who, "text": said})
    return out


def label(texts):
    import torch
    from gliner2 import AutoExtractor

    torch.set_num_threads(max(1, (os.cpu_count() or 4) - 1))
    started = time.perf_counter()
    model = AutoExtractor.from_pretrained(str(GLINER))
    model.eval()
    schema = model.create_schema().classification("situation", SITUATIONS)
    print(f"  GLiNER loaded in {time.perf_counter() - started:.1f}s; labelling {len(texts)} texts", flush=True)
    labels = []
    for start in range(0, len(texts), 64):
        batch = texts[start : start + 64]
        for r in model.batch_extract(batch, schema, batch_size=16, threshold=0.3, include_confidence=True):
            found = r.get("situation")
            if isinstance(found, list):
                found = found[0] if found else None
            if isinstance(found, dict):
                labels.append((found.get("label") or "chit-chat", float(found.get("confidence") or 0)))
            elif isinstance(found, str):
                labels.append((found, 1.0))
            else:
                labels.append(("chit-chat", 0.0))
        print(f"  GLiNER {min(start + 64, len(texts))}/{len(texts)}", flush=True)
    return labels


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-skill", type=int, default=12, help="pairs listed per skill")
    ap.add_argument("--candidates", type=int, default=60, help="best BM25 candidates per skill sent to GLiNER")
    args = ap.parse_args()

    print("Loading the skills' lines from disco.db", flush=True)
    lines = load_game_lines()
    print(f"  {len(lines)} lines from {len({l['skill'] for l in lines})} skills", flush=True)

    print("BM25 over your messages in log.db", flush=True)
    cands, rows = bm25_candidates(lines, per_line=2)

    # The strongest BM25 candidates per skill, one per chunk, go on to GLiNER.
    by_skill = defaultdict(list)
    for c in sorted(cands, key=lambda c: (len(c["shared"]), c["bm25"]), reverse=True):
        by_skill[lines[c["line"]]["skill"]].append(c)
    picked = []
    for skill, cs in by_skill.items():
        seen = set()
        for c in cs:
            if c["chunk"] in seen:
                continue
            seen.add(c["chunk"])
            picked.append(c)
            if len(seen) >= args.candidates:
                break
    print(f"  {len(picked)} candidates go to GLiNER", flush=True)

    texts = []
    for c in picked:
        texts.append(lines[c["line"]]["text"])
        texts.append(" ".join(l.split(":", 1)[1] for l in owner_lines(rows[c["chunk"]][5])))
    labels = label(texts)

    log = sqlite3.connect(f"file:{LOG_DB}?mode=ro", uri=True)
    kept = defaultdict(list)
    for n, c in enumerate(picked):
        (game_label, gconf), (my_label, mconf) = labels[2 * n], labels[2 * n + 1]
        if game_label != my_label or game_label == "chit-chat":
            continue
        line = lines[c["line"]]
        platform, conv, with_who, place, at, text = rows[c["chunk"]]
        prev, nxt = context(log, conv, at)
        kept[line["skill"]].append(
            {
                "situation": game_label,
                "confidence": round(min(gconf, mconf), 3),
                "bm25": round(c["bm25"], 3),
                "sharedWords": c["shared"],
                "game": {k: line[k] for k in ("text", "conversation", "before", "after")},
                "you": {
                    "platform": platform,
                    "at": at,
                    "place": json.loads(place).get("kind") if place else None,
                    "with": json.loads(with_who) if with_who else [],
                    "lines": split_lines(text),
                    "before": split_lines(prev) if prev else [],
                    "after": split_lines(nxt) if nxt else [],
                },
            }
        )

    result = []
    for attribute, skills in SKILLS.items():
        for skill in skills:
            pairs = sorted(kept.get(skill, []), key=lambda p: (p["confidence"], len(p["sharedWords"]), p["bm25"]), reverse=True)
            result.append({"skill": skill, "attribute": attribute, "pairs": pairs[: args.per_skill]})

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")

    md = ["# Skills paired with your messages", "", "Game lines from data/disco-api/disco.db; your messages from log.db (BM25), situations from GLiNER 2.5.", ""]
    for s in result:
        md.append(f"## {s['skill']} ({s['attribute']})")
        if not s["pairs"]:
            md.append("_No pairs where both sides landed on the same situation._\n")
            continue
        for p in s["pairs"]:
            g, y = p["game"], p["you"]
            mine = [l["text"] for l in y["lines"] if l["who"] == "You"]
            md.append(f"- **{p['situation']}** — {s['skill'].upper()}: “{g['text']}” _({g['conversation']})_")
            md.append(f"  - You, {(y['at'] or '')[:10]} on {y['platform']}: “{' / '.join(mine)}”")
        md.append("")
    OUT_MD.write_text("\n".join(md), encoding="utf-8")

    total = sum(len(s["pairs"]) for s in result)
    print(f"\n{total} pairs across {sum(1 for s in result if s['pairs'])} skills")
    print(f"  {OUT_JSON}\n  {OUT_MD}")


if __name__ == "__main__":
    sys.exit(main())
