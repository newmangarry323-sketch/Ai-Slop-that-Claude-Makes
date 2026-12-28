"""every 3D frame the timeline asks for must exist as a real render, readable and the right size"""
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from timeline import *
need={}
for x in SH:
    if x.src.startswith('seq:'):
        for u in range(x.n): need.setdefault(name_of(x),set()).add(int(round(x.start+u*x.rate)))
bad=0
for k,v in sorted(need.items()):
    miss=[i for i in sorted(v) if not os.path.exists(f'{R}/{RD}/{k}_{i:03d}.png')]; corrupt=[i for i in sorted(v) if i not in miss and (lambda a: a is None or a.shape!=((720,1280,3) if not VERT else (1280,720,3)))(cv2.imread(f'{R}/{RD}/{k}_{i:03d}.png'))]
    if miss or corrupt: bad+=1; print(k,'needs',len(v),'missing',miss,'corrupt',corrupt)
print('sequences',len(need),'frames',sum(map(len,need.values())),'with problems',bad)
