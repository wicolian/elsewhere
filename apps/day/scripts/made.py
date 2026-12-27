#!/usr/bin/env python3
"""Rebuild the Build Break snapshot. HEDRA_API_KEY must be in the environment.
Run python3 scripts/made.py PATH_TO_ORIGINAL_FILM_REQUESTS in apps/day, then
format src/pages/made/jobs.json with Prettier. Reads Hedra and the private
shoot folder. Never downloads assets or publishes prompts, URLs or voices.
"""
import json
import os
import re
import sys
import time
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

SHOOT = Path(sys.argv[1])
START, END = "2026-12-26", "2026-12-27T14:42:06Z"
AVATAR = "hedra-avatar"
VOICE = "elevenlabs-flash-v2"
IMAGES = {"nano-banana-2.1", "gpt-image-2.5-flare"}
LETTER = "A small toy person asks a friend for a favour, friendly and hopeful,"
# Earlier edits of six speeches, two of them filmed twice, and the first station master.
CUTS = ["t-ask-1", "t-big-1", "t-quiet-1", "t-people-1", "t-keep-1", "t-keep-2",
        "n-t-keep-1", "n-t-keep-2", "p-keep"]


def get(path):
    req = Request("https://api.hedra.com/v3/" + path,
                  headers={"Authorization": "Bearer " + os.environ["HEDRA_API_KEY"]})
    for attempt in range(4):
        try:
            with urlopen(req, timeout=30) as answer:
                return json.load(answer, parse_float=Decimal)
        except HTTPError as error:
            if error.code != 429 or attempt == 3:
                raise
            time.sleep(int(error.headers.get("Retry-After", "15")))


def jobs():
    url = "jobs?limit=100"
    seen = set()
    while url:
        page = get(url)
        for job in page["data"]:
            if START <= job["created_at"] < END:
                assert job["job_id"] not in seen and job["currency"] == "USD"
                assert job["status"] == "COMPLETED"
                seen.add(job["job_id"])
                yield job
        cursor = page.get("next_cursor")
        url = "jobs?limit=100&cursor=" + quote(cursor, safe="") if cursor else None


def total(rows):
    return {"jobs": len(rows), "usd": float(sum(j["cost"] for j in rows))}


def seconds(start, end):
    return round((datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds(), 2)


def original(path):
    folder, name = path.split("/")
    if folder == "pitch":
        return "n-" + name
    if folder == "crew":
        return "n-p-keep" if name == "keep" else "p-" + name
    return {"school": "school-call", "dad-no": "dad-no-1"}.get(name, name)


def matches(name, films):
    request = "dad-clip.json" if name == "dad-no-1" else name + ".clip.json"
    prompt = json.loads((SHOOT / request).read_text())["prompt"]
    choices = [f for f in films if f["prompt"] == prompt]
    log = SHOOT / (name + ".log")
    info = log.read_text() if log.exists() else ""
    ids = set(re.findall(r"job_[a-f0-9-]{36}", info))
    fee = re.search(r"COMPLETED \d+s ([\d.]+)", info)
    if ids:
        choices = [f for f in choices if f["job_id"] in ids]
    if fee:
        choices = [f for f in choices if f["cost"] == Decimal(fee[1])]
    assert choices, name
    return choices


def main():
    rows = list(jobs())
    films = [r for r in rows if r["model"] == AVATAR]
    for film in films:
        result = get("jobs/" + film["job_id"])
        film["prompt"] = result["prompt"]
        film["end"] = next(e["timestamp"] for e in result["logs"] if e["event"] == "completed")
        film["length"] = result["outputs"][0]["duration_ms"] / 1000
        time.sleep(1)  # stay below the status read limit

    paths = sorted(str(f.relative_to("public").with_suffix("")) for f in Path("public").glob("*/*.mp4")
                   if f.stem != "dad-reel")
    used = {p: matches(original(p), films) for p in paths}
    earlier = [matches(name, films) for name in CUTS]
    cut = [f for f in films if any(f in group for group in earlier)]
    copies = [f for f in films if any(f in group for group in used.values())]
    assert len(copies) == len(paths) and len(cut) == len(CUTS)
    assert not any(f in copies for f in cut)
    letters = [f for f in films if f["prompt"].startswith(LETTER)]
    others = [f for f in films if f not in copies + cut + letters]
    assert len(others) == 1  # unrelated avatar job in this account
    project = [r for r in rows if r not in others]
    voices = [r for r in rows if r["model"] == VOICE]
    messages = []
    for f in letters:
        # The app sends the voice straight to Avatar. Require one voice in the
        # previous five seconds, with the same length to within one 25 fps frame.
        voice, = [v for v in voices if 0 < seconds(v["created_at"], f["created_at"]) < 5]
        duration = get("jobs/" + voice["job_id"])["outputs"][0]["duration_ms"] / 1000
        assert abs(duration - f["length"]) <= 0.04
        messages.append({"length": f["length"], "usd": float(voice["cost"] + f["cost"]),
                         "wait": seconds(voice["created_at"], f["end"])})
    text = [r for r in rows if r["model"] not in IMAGES | {AVATAR, VOICE}]
    models = {model: total([r for r in project if r["model"] == model])
              for model in sorted({r["model"] for r in project})}
    snapshot = {
        "account": total(rows), "excluded": total(others), "project": total(project),
        "models": models, "text": total(text), "pictures": total([r for r in rows if r["model"] in IMAGES]),
        "kept": total(copies), "cut": total(cut), "messages": messages,
        "films": {path: {"length": f["length"], "wait": seconds(f["created_at"], f["end"]),
                         "usd": float(f["cost"])} if len(group) == 1 else None
                  for path, group in used.items() for f in group[:1]},
    }
    Path("src/pages/made/jobs.json").write_text(json.dumps(snapshot, indent=2) + "\n")


if __name__ == "__main__":
    main()
