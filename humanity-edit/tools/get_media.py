"""Downloads the stills in media.txt from Wikimedia Commons and the Artemis II photos from NASA into $HUM/media, politely, and saves licence metadata."""
import json, os, re, sys, time, html, urllib.parse, urllib.request, urllib.error
H = os.path.dirname(os.path.abspath(__file__)); R = os.environ['HUM']; UA = 'humanity-edit-media-fetch/1.0 (one-off personal download)'
os.makedirs(R + '/media/nasa', exist_ok=True); MP = R + '/media/meta.json'; meta = json.load(open(MP)) if os.path.exists(MP) else {}
def get(url):
    for _ in range(12):
        try: time.sleep(.5); return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            time.sleep(min(61, int(e.headers.get('retry-after') or 5) + 1))        # the server says how long to wait
    raise RuntimeError('gave up: ' + url)
def save(path, url):
    if os.path.exists(path) and os.path.getsize(path): return False
    data = get(url); open(path, 'wb').write(data); return True          # fetch first: a failed download never leaves an empty file
free = lambda l: not re.search(r'sa\b|nc|nd\b|gfdl|fair', l.lower()) and bool(re.search(r'public domain|cc0|cc[- ]by|no restrictions', l.lower()))
strip = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', str(s or '')))).strip()
L = [l.rstrip('\n').split('|') for l in open(H + '/media.txt', encoding='utf-8') if l.strip() and l[0] != '#']; todo = [r for r in L if r[0] not in meta]
for i in range(0, len(todo), 40):
    q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'formatversion': 2, 'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'titles': '|'.join('File:' + r[1] for r in todo[i:i + 40])})
    T = {p['title']: p for p in json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages']}
    for k, t, w in todo[i:i + 40]:
        p = T.get('File:' + t.replace('_', ' '))
        if not p or 'imageinfo' not in p: print('missing', t); continue
        x = p['imageinfo'][0]; m = {a: strip(b.get('value')) for a, b in x['extmetadata'].items()}; lic = m.get('LicenseShortName', '')
        if not free(lic): print('licence changed, skipped:', t, lic); continue
        u = x['url'].split('?')[0]; n = u.rsplit('/', 1)[1]; e = n.rsplit('.', 1)[-1].lower(); size = max(s for s in (250, 330, 500, 960, 1280, 1920, 3840) if s <= int(w) and (s < x['width'] or s == 250))
        b = u.replace('upload.wikimedia.org/wikipedia/commons/', 'thumb.wikimedia.org/wikipedia/commons/thumb/'); src, ext = (f'{b}/lossy-page1-{size}px-{n}.jpg', 'jpg') if e in ('tif', 'tiff') else (f'{b}/{size}px-{n}', e)
        save(f'{R}/media/{k}.{ext}', src); meta[k] = dict(file=f'media/{k}.{ext}', title=t, page=x['descriptionurl'], lic=lic, artist=m.get('Artist', '')[:200], date=m.get('DateTimeOriginal', '')[:80], w=x['width'], h=x['height']); json.dump(meta, open(MP, 'w'), indent=1); print('ok', k, size)
for i in ('art002e013361', 'art002e009288', 'art002e021110', 'art002e009276'):
    if save(f'{R}/media/nasa/{i}.jpg', f'https://s3.amazonaws.com/images-assets.nasa.gov/image/{i}/{i}~large.jpg'): print('ok', i)
if save(R + '/media/nasa/art002e000192_orig.jpg', 'https://s3.amazonaws.com/images-assets.nasa.gov/image/art002e000192/art002e000192~orig.jpg'): print('ok art002e000192')
