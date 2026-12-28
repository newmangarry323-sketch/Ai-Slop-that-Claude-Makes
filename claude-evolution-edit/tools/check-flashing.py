"""How much of the picture flashes too often?

    python tools/check-flashing.py out/claude-evolution.mp4        (needs ffmpeg and numpy)

Follows the wording of WCAG 2.3.1: a flash is a pair of opposing changes in relative luminance of
10% or more where the darker side is below 0.80, and more than three in any one second is too many.
The picture is split into 16 x 9 blocks; for every one-second window this reports the share of blocks
that go over. It is a home-made check to catch mistakes, not a certified photosensitivity test.
"""
import json, subprocess, sys
import numpy as np

path = sys.argv[1]
info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries",
                                  "stream=r_frame_rate", "-of", "json", path], capture_output=True).stdout)
num, den = map(int, info["streams"][0]["r_frame_rate"].split("/"))
fps = num / den
W, H, ROWS, COLS = 54, 96, 16, 9
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={W}:{H}:flags=area",
                      "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
rgb = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.float32) / 255
rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)


def blocks(a):
    return a.reshape(len(a), ROWS, H // ROWS, COLS, W // COLS).mean((2, 4)).reshape(len(a), -1)


def swings(x, size, darker_than=None):
    """Mark every frame at which a block completes a change of at least `size` in a new direction."""
    out = np.zeros(x.shape, bool)
    for i in range(x.shape[1]):
        lo = hi = x[0, i]
        going = 0
        for t in range(1, len(x)):
            v = x[t, i]
            lo, hi = (min(lo, v) if going <= 0 else lo), (max(hi, v) if going >= 0 else hi)
            if going >= 0 and hi - v >= size and (darker_than is None or v < darker_than):
                out[t, i], going, lo = True, -1, v
            elif going <= 0 and v - lo >= size and (darker_than is None or lo < darker_than):
                out[t, i], going, hi = True, 1, v
    return out


luminance = blocks(rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32))
share_red = rgb[..., 0] / np.maximum(rgb.sum(3), 1e-4)
red = blocks(((share_red >= 0.8) & (rgb[..., 0] > 0.2)).astype(np.float32))
second = round(fps)
for name, marks in (("brightness", swings(luminance, 0.10, 0.80)), ("saturated red", swings(red, 0.5))):
    total = np.vstack([np.zeros((1, marks.shape[1])), np.cumsum(marks, 0)])
    flashes = (total[second:] - total[:-second]) // 2
    over = (flashes > 3).mean(1)
    t = over.argmax() / fps
    print(f"{name}: at worst {over.max():.0%} of the picture flashes more than 3 times in one second "
          f"(from {t:.1f} s, beat {t * 175 / 60:.0f}); typical second {np.median(over):.0%}")
    busy = np.flatnonzero(over > 0.15)
    for run in np.split(busy, np.flatnonzero(np.diff(busy) > 1) + 1) if len(busy) else []:
        a, b = run[0] / fps, run[-1] / fps + 1
        print(f"   above 15%: {a:5.1f}-{b:5.1f} s (beats {a * 175 / 60:.0f}-{b * 175 / 60:.0f}), peak {over[run].max():.0%}")
