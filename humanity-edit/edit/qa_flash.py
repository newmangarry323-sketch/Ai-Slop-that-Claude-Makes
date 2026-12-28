"""Photosensitivity check after WCAG 2.3.1 / ITU-R BT.1702: a flash is a pair of opposing changes of >=10 % relative luminance (darker state <80 %)
happening together over a block of at least 1/3 x 1/3 of the picture. More than three in any one second fails. Saturated-red flashes are counted the same way."""
import subprocess as sp, sys, numpy as np
F=sys.argv[1]; w,h=(192,108) if (lambda a,b:a>b)(*map(int,sp.run(['ffprobe','-v','error','-select_streams','v','-show_entries','stream=width,height','-of','csv=p=0',F],capture_output=True,text=True).stdout.strip().split(',')[:2])) else (108,192); p=sp.Popen(['ffmpeg','-v','error','-i',F,'-vf',f'scale={w}:{h}:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE)
LIN=np.array([(c/255/12.92 if c/255<=.04045 else ((c/255+.055)/1.055)**2.4) for c in range(256)],np.float32); bw,bh=w//3,h//3; X=range(0,w-bw+1,bw//4); Y=range(0,h-bh+1,bh//4); A=[];Rr=[]
while True:
    b=p.stdout.read(w*h*3)
    if len(b)<w*h*3: break
    c=LIN[np.frombuffer(b,np.uint8).reshape(h,w,3)]; L=c@np.array([.2126,.7152,.0722],np.float32); s=c.sum(2)+1e-6; red=np.where(c[...,0]/s>=.8,np.maximum(0,(c[...,0]-c[...,1]-c[...,2])*320),0)
    for q,o in((L,A),(red,Rr)):
        I=np.pad(q,((1,0),(1,0))).cumsum(0).cumsum(1); o.append([(I[y+bh,x+bw]-I[y,x+bw]-I[y+bh,x]+I[y,x])/(bw*bh) for y in Y for x in X])
A=np.array(A);Rr=np.array(Rr); T,n=A.shape
def transitions(S,th,dark):
    out=np.zeros((T,n),bool)
    for k in range(n):
        v=S[:,k]; lo=hi=v[0]; d=0
        for t in range(1,T):
            x=v[t]
            if d<=0:
                lo=min(lo,x)
                if x-lo>=th and lo<dark: out[t,k]=True; d=1; hi=x; continue
            if d>=0:
                hi=max(hi,x)
                if hi-x>=th and x<dark: out[t,k]=True; d=-1; lo=x
    return out
def worst(tr): c=np.vstack([np.zeros((1,n),int),np.cumsum(tr,0)]); return np.array([(c[t+1]-c[max(0,t-29)]).max() for t in range(T)])
for name,S_,th,dk in(('luminance',A,.10,.80),('saturated red',Rr,20,1e9)):
    m=worst(transitions(S_,th,dk)); bad=np.where(m>6)[0]; near=np.where(m>=5)[0]; near=[round(q[-1]/30,1) for q in np.split(near,np.where(np.diff(near)>1)[0]+1)] if len(near) else 'none'; print(f'{name}: worst second has {m.max()} transitions = {m.max()/2:.1f} flashes (limit 3) at {m.argmax()/30:.1f}s |','FAIL' if len(bad) else 'PASS',[ (round(q[0]/30,1),round(q[-1]/30,1)) for q in np.split(bad,np.where(np.diff(bad)>1)[0]+1)] if len(bad) else '','| seconds with 2.5 or more:',near)
