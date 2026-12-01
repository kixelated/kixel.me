#!/usr/bin/env python3
"""Render avatar.svg into a looping profile-picture GIF: an idle cat that glances around and blinks now and then.

Usage: avatar-gif.py <avatar.svg> <out.gif> [size]
Needs resvg, gifsicle, and ImageMagick on PATH; `bun run gif` fetches them with Nix.
"""

import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path

avatar, out = Path(sys.argv[1]), Path(sys.argv[2])
size = int(sys.argv[3]) if len(sys.argv) > 3 else 512

svg = avatar.read_text()


def element(id):
    m = re.search(rf'<path id="{id}"[^>]*/>', svg)
    if not m:
        sys.exit(f"{avatar}: no path with id {id}")
    return m.group(0)


background = re.search(r"<rect[^>]*/>", svg)
if not background:
    sys.exit(f"{avatar}: no background rect")
background = background.group(0)
body = element("body")
eyes = [element("eye-l"), element("eye-r")]

# Eye centers, so the blink squashes each eye in place like the page's `transform-box: fill-box`.
query = subprocess.run(["resvg", "--query-all", str(avatar)], check=True, capture_output=True, text=True).stdout
centers = {}
for line in query.splitlines():
    id, x, y, w, h = line.split(",")
    centers[id] = (float(x) + float(w) / 2, float(y) + float(h) / 2)


# Profile pictures are cropped to a circle, which would clip the feet; shrink the cat to fit inside it.
FIT = 0.86


def frame(x, y, lid):
    """One frame looking toward (x, y) in [-1, 1], with eyes scaled vertically by lid; offsets match kixel.me."""
    lids = "".join(
        f'<g transform="translate({cx} {cy}) scale(1 {lid}) translate({-cx} {-cy})">{e}</g>'
        for e, (cx, cy) in zip(eyes, (centers["eye-l"], centers["eye-r"]))
    )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'
        f"{background}"
        f'<g transform="translate(128 128) scale({FIT}) translate(-128 -128)">'
        f'<g transform="translate({x * 3:.3f} {y * 2:.3f})">{body}'
        f'<g transform="translate({x * 7:.3f} {y * 6:.3f})">{lids}</g></g></g></svg>'
    )


# Timeline of (x, y, lid, delay in centiseconds). Holds are single long frames to keep the file small.
frames = []
pos = (0.0, 0.0)


def hold(cs):
    frames.append((*pos, 1.0, cs))


def blink():
    for lid, cs in ((0.5, 3), (0.12, 9), (0.5, 3)):
        frames.append((*pos, lid, cs))


def look(x, y, seconds):
    global pos
    steps = round(seconds * 20)  # 20 fps while moving
    x0, y0 = pos
    for i in range(1, steps + 1):
        t = i / steps
        e = (1 - math.cos(math.pi * t)) / 2  # ease in and out
        frames.append((x0 + (x - x0) * e, y0 + (y - y0) * e, 1.0, 5))
    pos = (x, y)


hold(280)
blink()
hold(160)
look(0.45, 0.2, 0.7)
hold(220)
look(-0.35, -0.1, 0.9)
hold(120)
blink()
hold(180)
look(0.0, 0.0, 0.7)
frames.pop()  # the glance home ends on the opening frame, which the loop shows next

with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    args = ["gifsicle", "--loopcount=forever", "-O3"]
    for i, (x, y, lid, cs) in enumerate(frames):
        src, png, gif = tmp / f"{i}.svg", tmp / f"{i}.png", tmp / f"{i}.gif"
        src.write_text(frame(x, y, lid))
        subprocess.run(["resvg", "-w", str(size), "-h", str(size), str(src), str(png)], check=True)
        subprocess.run(["magick", str(png), str(gif)], check=True)
        args += ["--delay", str(cs), str(gif)]
    subprocess.run([*args, "-o", str(out)], check=True)

total = sum(cs for *_, cs in frames)
print(f"{out}: {len(frames)} frames, {total / 100:.1f}s loop, {out.stat().st_size} bytes")
