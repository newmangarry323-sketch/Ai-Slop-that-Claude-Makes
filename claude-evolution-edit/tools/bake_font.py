"""Bake variable-font outlines into JSON so the edit can morph letters as plain geometry.

A variable font stores a few "master" drawings of each glyph and blends between them.
Blending is linear, so if we save the masters we can rebuild ANY width/weight at
runtime with simple arithmetic (see src/engine/font.ts) and no font loading at all.

Usage:  python tools/bake_font.py <anybody.woff2> <newsreader.woff2> <newsreader-italic.woff2> src/engine/fontdata.json
Needs:  pip install fonttools brotli uharfbuzz
Fonts:  the *-latin-standard-*.woff2 files in the npm packages @fontsource-variable/anybody and
        @fontsource-variable/newsreader. You only need this if you want to change the typeface.
"""
import io, json, sys
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import DecomposingRecordingPen

CHARS = ("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
         " .,:;-+/$%()&'!?=<>_#*\u00b7\u2013\u2014\u2019\u00d7\u207f\u2260\u2116\u2192\u00b2\u00b3")
KERN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,-"


def bake(path, masters):
    """masters: list of axis locations. Returns glyphs with one coordinate list per master."""
    base = TTFont(path)
    cmap = base.getBestCmap()
    chars = [c for c in CHARS if ord(c) in cmap]
    missing = [c for c in CHARS if ord(c) not in cmap]
    print(path.split("/")[-1], "missing:", missing)
    fonts, blobs = [], []
    for loc in masters:
        f = instancer.instantiateVariableFont(TTFont(path), loc, inplace=False, overlap=0)
        f.flavor = None
        buf = io.BytesIO(); f.save(buf); blobs.append(buf.getvalue()); fonts.append(TTFont(io.BytesIO(buf.getvalue())))
    glyphs = {}
    for ch in chars:
        name = cmap[ord(ch)]
        ops, coords, adv = None, [], []
        for f in fonts:
            gs = f.getGlyphSet(); pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
            o, xy = "", []
            for op, args in pen.value:
                if op == "moveTo": o += "M"; xy += args[0]
                elif op == "lineTo": o += "L"; xy += args[0]
                elif op == "qCurveTo":
                    pts = list(args)
                    assert pts[-1] is not None, "unexpected all-off-curve contour"
                    for i in range(len(pts) - 1):          # expand implied on-curve points
                        c = pts[i]
                        e = pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                        o += "Q"; xy += [c[0], c[1], e[0], e[1]]
                elif op == "closePath": o += "Z"
            if ops is None: ops = o
            assert ops == o, f"{ch}: masters are not compatible"
            coords.append([round(v, 1) for v in xy]); adv.append(f["hmtx"][name][0])
        glyphs[ch] = {"o": ops, "p": coords, "a": adv}
    # pair kerning at every master, measured by shaping each pair with HarfBuzz
    kern = {}
    ks = [c for c in KERN_CHARS if c in glyphs]
    hbf = [hb.Font(hb.Face(b)) for b in blobs]
    for a in ks:
        for b in ks:
            vals = []
            for i, f in enumerate(hbf):
                buf = hb.Buffer(); buf.add_str(a + b); buf.guess_segment_properties()
                hb.shape(f, buf, {"kern": True, "liga": False})
                w = sum(p.x_advance for p in buf.glyph_positions)
                vals.append(w - glyphs[a]["a"][i] - glyphs[b]["a"][i])
            if any(abs(v) > 2 for v in vals): kern[a + b] = vals
    os2 = fonts[0]["OS/2"]
    return {"upem": fonts[0]["head"].unitsPerEm, "cap": os2.sCapHeight, "x": os2.sxHeight, "glyphs": glyphs, "kern": kern}


anybody, newsreader, italic, out = sys.argv[1:5]
data = {
    # order matters: font.ts blends [w50,w100,w150] at weight 100 and then at weight 900
    "display": bake(anybody, [{"wdth": w, "wght": g} for g in (100, 900) for w in (50, 100, 150)]),
    # the quiet serif: display optical size, regular -> bold
    "serif": bake(newsreader, [{"opsz": 72, "wght": g} for g in (400, 800)]),
    "italic": bake(italic, [{"opsz": 72, "wght": g} for g in (400, 800)]),
}
json.dump(data, open(out, "w"), separators=(",", ":"), ensure_ascii=False)
print("kern pairs", len(data["display"]["kern"]), len(data["serif"]["kern"]))
