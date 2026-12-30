"""Cut video clips to the last 37 seconds of "Nightcore - Rockefeller Street".

    pip install numpy opencv-python-headless        (ffmpeg must be installed too)
    python cut.py song.mp3 clips/                   vertical, 1080 x 1920
    python cut.py song.mp3 clips/ --wide            1920 x 1080
    python cut.py song.mp3 clips/ --cuts cuts.txt   you choose the moments

Every run writes out/cuts.txt: the moment used for each cut. Edit it, pass it back with --cuts.
"""
import argparse, subprocess, sys
from pathlib import Path
import cv2
import numpy as np

# ---- the edit, as data: this is the part to play with ----
BPM = 162.5            # measured from the song
SONG_START = 106.612   # seconds: the quiet part. The drop is 32 beats later, at 1:58.427
FPS = 60
TOTAL_BEATS = 100
BLACK = (31, 32)       # the song goes silent for this beat, so the picture does too
FADE_FROM = 94         # last hit is on beat 92, then it rings out
# (first beat, last beat, "calm" or "action")
CUTS = [(0, 8, "calm"), (8, 16, "calm"), (16, 20, "calm"), (20, 24, "calm"),
        (24, 26, "calm"), (26, 28, "calm"), (28, 30, "calm"), (30, 31, "action"),
        (32, 36, "action"), (36, 38, "action"), (38, 40, "action"), (40, 44, "action"),
        (44, 46, "action"), (46, 48, "action"),
        (48, 52, "action"), (52, 54, "action"), (54, 56, "action"), (56, 60, "action"),
        (60, 61, "action"), (61, 62, "action"), (62, 63, "action"), (63, 64, "action"),
        (64, 68, "action"), (68, 70, "action"), (70, 72, "action"), (72, 76, "action"),
        (76, 78, "action"), (78, 80, "action"),
        (80, 84, "action"), (84, 86, "action"), (86, 88, "action"),
        (88, 89, "action"), (89, 90, "action"), (90, 91, "action"), (91, 92, "action"),
        (92, 100, "calm")]
BEAT = 60 / BPM
VIDEO = {".mp4", ".mkv", ".mov", ".webm", ".m4v", ".avi"}


def speed(kind, u):
    """Playback speed at u beats into a cut. Action cuts slam in fast and settle to real time."""
    return 1 + 1.3 * np.exp(-u * 3.5) if kind == "action" else 1.0


def source_seconds(kind, beats):
    n = max(1, round(beats * BEAT * FPS))
    return sum(speed(kind, i / FPS / BEAT) for i in range(n)) / FPS


def analyse(path):
    """Small grey frames at 12 fps -> list of shots, each with brightness and motion per sample."""
    w, h, rate = 96, 54, 12
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v:0", "-vf",
                        f"fps={rate},scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                       capture_output=True)
    f = np.frombuffer(r.stdout, np.uint8)
    if len(f) < w * h * 3 * 2:
        sys.exit(f"could not read any video from {path}: {r.stderr.decode()[:300]}")
    f = f.reshape(-1, h, w, 3).astype(np.float32)
    diff = np.r_[0, np.abs(np.diff(f, axis=0)).mean((1, 2, 3))]
    hist = np.stack([np.histogramdd(x.reshape(-1, 3), bins=(6,) * 3, range=[(0, 256)] * 3)[0].ravel() for x in f])
    change = np.r_[0, np.abs(np.diff(hist, axis=0)).sum(1) / (2 * w * h)]
    usual = np.array([np.median(diff[max(0, i - 6):i + 7]) for i in range(len(diff))])
    cut = (change > 0.35) & (diff > 12) & (diff > 2.2 * usual)
    edges = [0, *np.flatnonzero(cut), len(f)]
    light, detail = f.mean((1, 2, 3)), f.std((1, 2, 3))
    return [dict(path=path, a=a / rate, b=b / rate, rate=rate, light=light[a:b], detail=detail[a:b],
                 motion=np.r_[diff[a + 1:b], 0]) for a, b in zip(edges, edges[1:]) if b - a >= 4]


def choose(shots):
    """Longest cuts pick first. No footage is used twice."""
    used, plan = [], {}
    scale = np.percentile(np.concatenate([s["motion"] for s in shots]), 90) + 1e-6
    for c in sorted(range(len(CUTS)), key=lambda c: (CUTS[c][0] != 32, CUTS[c][0] - CUTS[c][1])):
        first, last, kind = CUTS[c]
        need, best = source_seconds(kind, last - first), None
        for s in shots:
            r, n = s["rate"], int(np.ceil(need * s["rate"]))
            # stay a little inside the shot, so neither end shows a neighbouring frame
            for i in range(1, len(s["motion"]) - n - 1):
                t = s["a"] + i / r
                if any(p == s["path"] and t < y + .1 and t + need > x - .1 for p, x, y in used):
                    continue
                if s["light"][i:i + n].min() < 12 or s["detail"][i:i + n].min() < 9:
                    continue                                   # black, fades, plain title cards
                m = min(s["motion"][i:i + n].mean() / scale, 1.2)
                score = m if kind == "action" else 0.6 - abs(m - 0.25)
                score -= 0.15 * sum(p == s["path"] and s["a"] <= x < s["b"] for p, x, _ in used)
                if best is None or score > best[0]:
                    best = (score, s["path"], t)
        if best is None:
            sys.exit(f"Not enough unused footage for beats {first}-{last} ({need:.1f} s in one unbroken shot).\n"
                     "Add more clips, split that line of CUTS into shorter cuts, or choose moments with --cuts.")
        plan[c] = best[1:]
        used.append((best[1], best[2], best[2] + need))
    return plan


def read_cuts(path, folder):
    lines = [x.split("#")[0].strip() for x in Path(path).read_text(encoding="utf-8").splitlines()]
    lines = [x for x in lines if x]
    if len(lines) != len(CUTS):
        sys.exit(f"{path} has {len(lines)} moments, the edit has {len(CUTS)} cuts")
    plan = {}
    for i, x in enumerate(lines):
        t, name = x.split(maxsplit=1)
        if not (folder / name).is_file():
            sys.exit(f"{path}: no such clip: {folder / name}")
        plan[i] = (folder / name, float(t))
    return plan


def load(path, start, seconds, W, H):
    """Decode one moment at 60 fps, scaled to cover the frame."""
    n = int(np.ceil(seconds * FPS)) + 1
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.3f}", "-i", str(path), "-map", "0:v:0",
                        "-vf", f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,setsar=1",
                        "-frames:v", str(n), "-c:v", "ppm", "-f", "image2pipe", "-"], capture_output=True)
    raw = r.stdout
    if not raw.startswith(b"P6"):
        sys.exit(f"nothing to read in {path} at {start:.2f} s {r.stderr.decode()[:300]}")
    head = raw.split(b"\n", 3)
    w, h = map(int, head[1].split())
    size = w * h * 3
    skip = len(raw[:-len(head[3])]) if head[3] else 0
    k = len(raw) // (skip + size)
    return np.frombuffer(raw[:k * (skip + size)], np.uint8).reshape(k, -1)[:, skip:].reshape(k, h, w, 3)


def focus(frames, W):
    """Where to crop: the horizontal centre of the movement, kept away from the edges."""
    h, w = frames.shape[1:3]
    if w <= W + 2:
        return w / 2
    step = max(1, len(frames) // 8)
    small = np.stack([cv2.resize(f, (64, 36), interpolation=cv2.INTER_AREA) for f in frames[::step]]).astype(np.float32)
    move = np.abs(np.diff(small, axis=0)).mean((0, 1, 3)) if len(small) > 1 else np.ones(64)
    move = np.maximum(move - np.median(move), 0) + 1e-3
    x = (move * (np.arange(64) + .5)).sum() / move.sum() / 64 * w
    return float(np.clip(x, W / 2, w - W / 2))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("song", type=Path)
    ap.add_argument("clips", type=Path)
    ap.add_argument("--wide", action="store_true")
    ap.add_argument("--cuts")
    ap.add_argument("--out", type=Path, default=Path("out/edit.mp4"))
    o = ap.parse_args()
    W, H = (1920, 1080) if o.wide else (1080, 1920)
    if o.cuts:
        plan = read_cuts(o.cuts, o.clips)
    else:
        files = sorted(p for p in o.clips.iterdir() if p.suffix.lower() in VIDEO)
        if not files:
            sys.exit(f"no video files in {o.clips}")
        shots = [s for p in files for s in analyse(p)]
        print(f"{len(files)} clips, {len(shots)} shots found")
        plan = choose(shots)
    o.out.parent.mkdir(parents=True, exist_ok=True)
    note = "".join(f"{plan[i][1]:8.2f}  {plan[i][0].name}    # beats {a}-{b}, {k}\n" for i, (a, b, k) in enumerate(CUTS))
    (o.out.parent / "cuts.txt").write_text("# seconds into the clip, clip name\n" + note, encoding="utf-8")

    seconds = TOTAL_BEATS * BEAT
    total = round(seconds * FPS)
    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-ss", str(SONG_START), "-t", f"{seconds:.4f}", "-i", str(o.song), "-map", "0:v", "-map", "1:a:0",
         "-af", f"afade=t=in:d=0.02,afade=t=out:st={seconds - 1:.3f}:d=1",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
         "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
         "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", str(o.out)], stdin=subprocess.PIPE)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vignette = 1 - 0.38 * np.clip(((xx / W - .5) ** 2 + (yy / H - .5) ** 2) * 2, 0, 1)[..., None]
    x = np.arange(256) / 255
    curve = np.clip((x + 0.22 * (x - .5) * 4 * x * (1 - x)) * 255, 0, 255).astype(np.uint8)   # contrast
    rng = np.random.default_rng(1)
    current = -1
    for n in range(total):
        beat = n / FPS / BEAT
        c = next((i for i, (a, b, _) in enumerate(CUTS) if a <= beat + 1e-6 < b), None)
        if c is None:
            assert BLACK[0] <= beat + 1e-6 < BLACK[1], f"no cut covers beat {beat}"
            enc.stdin.write(bytes(W * H * 3))
            continue
        a, b, kind = CUTS[c]
        if c != current:
            current, frames, pos = c, load(*plan[c], source_seconds(kind, b - a), W, H), 0.0
            cx, cy = focus(frames, W), frames.shape[1] / 2
            print(f"beats {a}-{b}", end="  ", flush=True)
        u = beat - a
        since = beat % 1
        punch = np.exp(-since * 5) if kind == "action" else 0
        zoom = 1.03 + 0.012 * u / (b - a) + 0.055 * punch
        room = 0.012 * W * punch
        dx, dy = rng.uniform(-1, 1, 2) * room if punch > .05 else (0, 0)
        M = np.float32([[zoom, 0, W / 2 - cx * zoom + dx], [0, zoom, H / 2 - cy * zoom + dy]])
        img = cv2.warpAffine(frames[min(int(pos), len(frames) - 1)], M, (W, H), flags=cv2.INTER_LINEAR,
                             borderMode=cv2.BORDER_REPLICATE)
        pos += speed(kind, u)
        img = cv2.LUT(img, curve).astype(np.float32) * vignette
        if beat >= FADE_FROM:
            img *= 1 - (beat - FADE_FROM) / (TOTAL_BEATS - FADE_FROM)
        enc.stdin.write(np.clip(img, 0, 255).astype(np.uint8).tobytes())
    enc.stdin.close()
    if enc.wait():
        sys.exit("ffmpeg failed")
    print(f"\n{o.out}  ({seconds:.1f} s)\n{o.out.parent / 'cuts.txt'}")


if __name__ == "__main__":
    main()
