"""Checks on the finished file.  usage: qa_final.py film.mp4 original_song.(mp3|wav)"""
import json, subprocess as sp, sys, numpy as np
F, SONG = sys.argv[1:3]
j = json.loads(sp.run(['ffprobe', '-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', F], capture_output=True, text=True).stdout)
v = next(s for s in j['streams'] if s['codec_type'] == 'video'); a = next(s for s in j['streams'] if s['codec_type'] == 'audio')
print('video ', v['codec_name'], v['profile'], f"{v['width']}x{v['height']}", v['r_frame_rate'], 'fps,', v['nb_read_packets'], 'frames,', v['pix_fmt'], v.get('color_space'))
print('audio ', a['codec_name'], a['sample_rate'], 'Hz,', round(int(a.get('bit_rate', 0)) / 1000), 'kb/s'); print('file  ', j['format']['duration'], 's,', round(int(j['format']['size']) / 1e6, 1), 'MB,', round(int(j['format']['bit_rate']) / 1e6, 1), 'Mb/s')
print('decode errors:', sp.run(['ffmpeg', '-v', 'error', '-i', F, '-f', 'null', '-'], capture_output=True, text=True).stderr.strip() or 'none')
# black or frozen frames
w, h = (64, 36) if v['width'] > v['height'] else (36, 64); p = sp.Popen(['ffmpeg', '-v', 'error', '-i', F, '-vf', f'scale={w}:{h}:flags=area,format=gray', '-f', 'rawvideo', '-'], stdout=sp.PIPE); G = np.frombuffer(p.stdout.read(), np.uint8).reshape(-1, h, w).astype(int)
runs = lambda ix: [(int(q[0]), int(q[-1])) for q in np.split(ix, np.where(np.diff(ix) > 1)[0] + 1)] if len(ix) else 'none'
print('black frames:', runs(np.where(G.max((1, 2)) < 20)[0]), '| frozen frames:', runs(np.where(np.abs(np.diff(G, axis=0)).max((1, 2)) == 0)[0]))
# is the song still exactly where it was?
pcm = lambda p: np.frombuffer(sp.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32); x, y = pcm(SONG), pcm(F); print('samples: song', len(x), 'film', len(y))
for s in (2, 60, 120):
    i = s * 48000; q = y[i:i + 48000]; r = x[i - 4800:i + 52800]; c = np.correlate(r, q, 'valid'); k = int(c.argmax()); print(f'sound at {s:3d} s: offset {(k - 4800) / 48:+.3f} ms, match {c[k] / np.sqrt((r[k:k + 48000] ** 2).sum() * (q ** 2).sum()):.4f}')
