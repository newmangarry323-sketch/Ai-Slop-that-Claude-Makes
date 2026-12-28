"""contact sheets straight from the finished file: every shot, early and late.  qa_sheet.py film.mp4 outprefix [parts]"""
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from timeline import *
F,out=sys.argv[1:3]; parts=int(sys.argv[3]) if len(sys.argv)>3 else 4; want={}
for x in SH:
    for j,q in enumerate((.28,.88)): want.setdefault(x.f0+int((x.n-1)*q),[]).append((x.idx,j))
w,h=(236,133) if not VERT else (118,210); p=subprocess.Popen(['ffmpeg','-v','error','-i',F,'-vf',f'scale={w}:{h}:flags=area','-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE); T={}
for f in range(TOTAL):
    b=p.stdout.read(w*h*3)
    if f in want:
        for k in want[f]: T[k]=np.frombuffer(b,np.uint8).reshape(h,w,3)
n=(len(SH)+parts-1)//parts
for q in range(parts):
    L=[T[(i,j)] for i in range(q*n,min(len(SH),(q+1)*n)) for j in(0,1)]; c=8 if not VERT else 16; r=(len(L)+c-1)//c; o=np.zeros((r*h,c*w,3),np.uint8)
    for k,t in enumerate(L): o[(k//c)*h:(k//c+1)*h,(k%c)*w:(k%c+1)*w]=t
    cv2.imwrite(f'{out}{q}.jpg',o,[1,88])
