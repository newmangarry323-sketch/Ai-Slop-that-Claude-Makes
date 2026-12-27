"""Makes the few pictures that are derived from the downloads. Run once after get_media.py.
lucyw/jesusw: tall pictures on a wide canvas of their own background colour. earthdisc: the Earth cut out of the Artemis II photo.
plume: rocket exhaust with shock diamonds, painted from a formula. saturn_t: NASA's Saturn V tank texture, navy background repainted white."""
import cv2, json, os, sys, numpy as np
R = os.environ['HUM']; M = R + '/media/'
def wide(src, out, cx, black, soft, top=0.0, grow=1.0):
    im = cv2.imread(M + src); h, w = im.shape[:2]; H = int(h * grow); W = int(H * 16 / 9); bg = np.median(np.vstack([im[:, :12].reshape(-1, 3), im[:, -12:].reshape(-1, 3)]), axis=0)
    r = np.linspace(0, 1, soft) ** 1.5; m = np.ones((h, w, 1), np.float32); m[:, :soft] *= r[None, :, None]; m[:, -soft:] *= r[::-1][None, :, None]
    can = np.full((H, W, 3), bg, np.float32); y, x = int(h * top), int(cx * W - w / 2); can[y:y + h, x:x + w] = im * m + bg * (1 - m); cv2.imwrite(M + out, np.clip(can - black, 0, 255).astype(np.uint8), [1, 95])
def earth():
    im = cv2.imread(M + 'nasa/art002e000192_orig.jpg'); cx, cy, rad = 2651.19, 1577.04, 1467.67      # limb circle fitted to the photo
    open(M + 'earthdisc.txt', 'w').write(f'{cx} {cy} {rad}'); r = int(round(rad)); x, y = int(round(cx)), int(round(cy)); cv2.imwrite(M + 'earthdisc.png', cv2.resize(im[y - r:y + r, x - r:x + r], (900, 900), interpolation=cv2.INTER_AREA))
def plume():
    W, H = 1600, 400; x = np.linspace(0, 1, W)[None]; y = np.linspace(-1, 1, H)[:, None]; I = np.zeros((H, W)); C = np.zeros((H, W))
    for yc in (-.40, .40):
        r = np.abs(y - yc * (1 - .12 * x)); w = .20 * (1 + .55 * x) * np.clip(x / .03 + .55, 0, 1); I += np.exp(-(r / w) ** 2 * 1.6) * np.exp(-2.4 * x) * .75; xk, p = .035, .125
        for _ in range(9): xc = xk + p / 2; C += np.clip(1 - (np.abs(x - xc) / (p * .5) + r / (w * .78)), 0, 1) ** .75 * np.exp(-2.1 * xc) * 1.25; xk += p; p *= 1.035
    T = np.clip(cv2.GaussianBlur(I, (0, 0), 9) * .62 + cv2.GaussianBlur(C, (0, 0), 5), 0, 1.6) * np.clip((1 - x) / .35, 0, 1) ** 1.2; t = np.clip(T / 1.25, 0, 1)[..., None]; a, b, c = np.array([1, .30, .05]), np.array([1, .66, .25]), np.array([1, .97, .88])
    cv2.imwrite(M + 'plume.png', (np.dstack([np.where(t < .5, a + (b - a) * (t * 2), b + (c - b) * (t * 2 - 1))[..., ::-1], np.clip(T * 1.05, 0, 1)]) * 255).astype(np.uint8))
def saturn(texture):
    im = cv2.imread(texture); flag = (np.abs(im.astype(int) - im[5, 5].astype(int)).sum(2) >= 40).astype(np.uint8); n, _, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(flag, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))); keep = np.zeros_like(flag)
    for x, y, w, h, _ in st[1:n]: keep[y:y + h, x:x + w] = 1
    cv2.imwrite(M + 'saturn_t.png', np.where(keep[..., None] > 0, im, np.uint8([250, 250, 250])))
if __name__ == '__main__':
    wide('lucy.jpg', 'lucyw.jpg', .80, 4, 40, .05, 1.12); wide('jesus.jpg', 'jesusw.jpg', .60, 0, 160); earth(); plume()
    if len(sys.argv) > 1: saturn(sys.argv[1])                      # the image SATURNVT, extracted from NASA's 'Saturn V.glb'
    mp = M + 'meta.json'; m = json.load(open(mp))
    for a, b in (('lucyw', 'lucy'), ('jesusw', 'jesus')):
        if b in m: m[a] = {**m[b], 'file': f'media/{a}.jpg'}
    json.dump(m, open(mp, 'w'), indent=1); print('derived pictures written')
