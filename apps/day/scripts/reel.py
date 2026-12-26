#!/usr/bin/env python3
"""Dad's reel: every clip he has, in one film, and for each picture how open his mouth is and where his head is.

With it he can say words that nobody filmed: the page picks, for every moment of his voice, a picture with the right mouth
(src/pages/weekend/mouth.ts). Needs ffmpeg and numpy. Run it in apps/day after a clip has changed.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np

TALK = Path("public/talk")
CLIPS = "hello works moved choir late early football swim clash again back done phone fever toy".split()
FPS = 25
ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

files = [TALK / f"show-{clip}.mp4" for clip in CLIPS] + [TALK / "dad-yes.mp4", TALK / "dad-no.mp4"]
with tempfile.NamedTemporaryFile("w", suffix=".txt") as names:
    names.write("".join(f"file '{file.resolve()}'\n" for file in files))
    names.flush()
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", names.name, "-an", "-vf", f"fps={FPS},scale=480:480",
         "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-g", "10", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(TALK / "dad-reel.mp4")],
        check=True,
    )  # fmt: skip


def pictures(what: str, width: int, height: int):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(TALK / "dad-reel.mp4"), "-vf", what, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        check=True, capture_output=True,
    ).stdout  # fmt: skip
    return np.frombuffer(raw, np.uint8).reshape(-1, height, width, 3)


# The inside of his mouth is the only dark red below his glasses.
chin = pictures("crop=110:110:185:280", 110, 110).astype(np.int16)
r, g, b = chin[..., 0], chin[..., 1], chin[..., 2]
inside = ((g < 72) & (r - g > 45) & (r - b > 40)).sum((1, 2))
mouth = np.minimum(1, np.sqrt(np.maximum(0, inside - 30) / 600))

# His glasses say where his head is.
heads = []
for face in pictures("scale=240:240,crop=120:105:60:80", 120, 105):
    face = face.astype(np.int16)
    y, x = np.nonzero((face.sum(2) < 190) & (face.max(2) - face.min(2) < 40))
    heads.append((x.mean(), y.mean()))
heads = np.array(heads)
boxes, place = np.unique((heads / 2.5).astype(int), axis=0, return_inverse=True)
place = place.ravel()
assert len(boxes) <= len(ABC)

(TALK / "dad-reel.json").write_text(
    json.dumps(
        {
            "fps": FPS,
            "mouth": "".join(ABC[int(round(m * 35))] for m in mouth),
            "place": "".join(ABC[p] for p in place),
            "heads": [[round(float(v), 1) for v in heads[place == p].mean(0)] for p in range(len(boxes))],
        }
    )
)
print(len(mouth), "pictures", len(boxes), "places")
