"""Renders the film in parallel and adds the song.  usage: render.py out.mp4 song.mp3 [workers] [crf]"""
import sys, os, subprocess as sp, time, shutil
H = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) > 2 and sys.argv[1] == '--part':            # one worker: takes the next free piece until none is left
    sys.path.insert(0, H); from timeline import go, TOTAL
    d, n, crf = sys.argv[2], int(sys.argv[3]), sys.argv[4]
    for k in range(TOTAL // n):
        try: os.close(os.open(f'{d}/{k:03d}.lock', os.O_CREAT | os.O_EXCL))
        except FileExistsError: continue
        t = time.time(); go(k * n, (k + 1) * n, f'{d}/{k:03d}.mp4', crf); print(f'piece {k:03d} {time.time() - t:.0f}s', flush=True)
else:
    out, song = sys.argv[1:3]; w = int(sys.argv[3]) if len(sys.argv) > 3 else os.cpu_count(); crf = sys.argv[4] if len(sys.argv) > 4 else '17'; n = 120; d = out + '.parts'
    shutil.rmtree(d, ignore_errors=True); os.makedirs(d); P = [sp.Popen([sys.executable, __file__, '--part', d, str(n), crf]) for _ in range(w)]; assert all(p.wait() == 0 for p in P), 'a worker failed'
    L = sorted(f for f in os.listdir(d) if f.endswith('.mp4')); assert len(L) == 3840 // n, L; open(d + '/list.txt', 'w').write(''.join(f"file '{f}'\n" for f in L))
    sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', d + '/list.txt', '-i', song, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', '-map_metadata', '-1', out], check=True); print('done', out, round(os.path.getsize(out) / 1e6, 1), 'MB')
