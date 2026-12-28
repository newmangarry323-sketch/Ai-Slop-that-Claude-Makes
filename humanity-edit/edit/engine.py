"""Beat-locked edit renderer. 150 BPM at 30 fps = exactly 12 frames per beat; everything is a pure function of the frame number."""
import numpy as np, cv2, math, os, sys, json, glob, subprocess, hashlib
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
cv2.setNumThreads(1)
R=os.environ.get('HUM',os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); FPS=30; BEAT=12; HB=6; TOTAL=3840
W,H=[int(v) for v in os.environ.get('SIZE','1920x1080').split('x')]; K=H/1080 if W>=H else W/1080; VERT=H>W; RD='r3dv' if VERT else 'r3d'          # portrait has its own 3D renders
ease=lambda t:t*t*(3-2*t); out3=lambda t:1-(1-t)**3; lerp=lambda a,b,t:a+(b-a)*t; clamp=lambda v,a=0.,b=1.:max(a,min(b,v))
# ------------------------------------------------------------------ music
DROPS=((128,160),(288,320)); HITS=[0,3,6,10,13,16,19,22,26,30]          # half-beat offsets of the syncopated bass hits, repeating every 32
def section(f): b=f/BEAT; return next((k for k,(a,z) in enumerate(DROPS) if a<=b<z),None)
def last_hit(f):
    """frames since the most recent musical hit, and its weight"""
    d=section(f)
    if d is None: n=f//BEAT; return f-n*BEAT,(1.0 if n%2==0 else 1.35) if n>=32 else .75    # kick every beat; claps on 2 and 4 from bar 9
    g=(f-DROPS[d][0]*BEAT); c=g//(32*HB)*(32*HB); h=[c+x*HB for x in HITS if c+x*HB<=g]; return g-h[-1],2.6
# ------------------------------------------------------------------ sources
A={}                                                                      # key -> dict(path, tag)
def find(p):
    for q in (p,R+'/'+p): 
        if os.path.exists(q): return q
    g=glob.glob(R+'/media/'+p+'.*'); return g[0] if g else None
@lru_cache(maxsize=6)
def load(path): im=cv2.imread(path,cv2.IMREAD_COLOR); assert im is not None,path; return im
@lru_cache(maxsize=4)
def plate(path,scale_max,fit):
    """pre-scaled so that warps run close to 1:1 (no shimmer when shrinking, controlled sharpening when enlarging)"""
    im=load(path); s=1.0
    if scale_max<.97: s=scale_max; im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
    elif scale_max>1.12:
        s=min(scale_max,2.6); im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC); b=cv2.GaussianBlur(im,(0,0),1.1*s**.5); im=cv2.addWeighted(im,1.55,b,-.55,0)
    return im,s
def seq_frame(name,i):
    p=f'{R}/{RD}/{name}_{i:03d}.png'
    if not os.path.exists(p):
        g=sorted(glob.glob(f'{R}/{RD}/{name}_*.png')) or sorted(glob.glob(f'{R}/work/{"v1" if VERT else "s"}/{name}_*.png'))
        if not g: return np.full((720,1280,3),40,np.uint8)
        p=min(g,key=lambda q:abs(int(q[-7:-4])-i))
    im=cv2.imread(p,cv2.IMREAD_COLOR); s=max(W/im.shape[1],H/im.shape[0])*1.0
    im=cv2.resize(im,(int(round(im.shape[1]*s)),int(round(im.shape[0]*s))),interpolation=cv2.INTER_CUBIC); b=cv2.GaussianBlur(im,(0,0),1.6); return cv2.addWeighted(im,1.5,b,-.5,0)
def vid_frame(name,i): g=f'{R}/work/vid/{name}/{i:04d}.jpg'; return cv2.imread(g,cv2.IMREAD_COLOR)
# ------------------------------------------------------------------ camera
WIN=.64                                                                   # portrait: photos and paintings fill the top 64 % of the screen, so far more of each picture fits; below it they melt into a blurred continuation
def matrix(iw,ih,cx,cy,z,rot=0,dx=0,dy=0,s=1.0,hh=None):
    """source plate -> screen. (cx,cy) normalised point at screen centre, z>=1 relative to 'cover'"""
    hh=hh or H; k=max(W/iw,hh/ih)*z; hx,hy=W/2/k/iw,hh/2/k/ih; cx=clamp(cx,hx,1-hx) if hx<.5 else .5; cy=clamp(cy,hy,1-hy) if hy<.5 else .5
    a=math.radians(rot); c,sn=math.cos(a)*k,math.sin(a)*k; X,Y=cx*iw,cy*ih; return np.array([[c,-sn,W/2+dx-c*X+sn*Y],[sn,c,hh/2+dy-sn*X-c*Y]],np.float64)
@lru_cache(maxsize=4)
def meltmask(up): y=np.arange(H,dtype=np.float32)[:,None,None]/H; return ease(np.clip((y-.475+up*.6)/.185,0,1))
def melt(im,tail=0,up=0):
    """lower part of a portrait still: progressive blur into a mirrored continuation; tail=1 lets it run out to black (space, night, explosions)"""
    q=cv2.resize(im,(W//8,H//8),interpolation=cv2.INTER_AREA); q=cv2.GaussianBlur(q,(0,0),5.2*K); q=cv2.resize(q,(W,H),interpolation=cv2.INTER_CUBIC); y0=int(H*(.47-up*.6)); m=meltmask(up)[y0:]; o=im.copy(); y=np.arange(y0,H,dtype=np.float32)[:,None,None]/H; o[y0:]=np.clip((im[y0:]*(1-m)+q[y0:]*m)*(1-tail*ease(np.clip((y-.56+up*.8)/.17,0,1))),0,255).astype(np.uint8); return o
def vframe(x,iw,ih):
    """portrait framing of a still: (window height, from, to). By default derived from the landscape framing: same subject, a little tighter, wide pictures pan"""
    ar=iw/ih; full=x.vm=='full' or (x.vm is None and ar<.72); hh=H if full else H*(x.vw or WIN); vis=(W/hh)/ar
    if x.v: return hh,x.v[0],x.v[1]
    def c(q): wf=(1/q[2])*(min(1,(16/9)/ar)); return (q[0],q[1],max(1.0,vis/(wf*.80)))
    return hh,c(x.a),c(x.b)
def warp_mb(im,mats):
    if len(mats)==1: return cv2.warpAffine(im,mats[0],(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)
    acc=np.zeros((H,W,3),np.float32)
    for m in mats: cv2.accumulate(cv2.warpAffine(im,m,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101),acc)
    return cv2.convertScaleAbs(acc,alpha=1/len(mats))
# ------------------------------------------------------------------ look
def lut(con,bri,gam,black,tl,th):
    x=np.linspace(0,1,256); y=np.clip(x*bri,0,1)**gam; y=np.clip((y-.5)*con+.5+.0*x,0,1); s=y*y*(3-2*y); y=lerp(y,s,.22); y=black+(1-black)*y; L=np.zeros((256,1,3),np.uint8)
    for c in range(3): t=lerp(tl[c],th[c],y); L[:,0,c]=np.clip(y*t*255,0,255)
    return L
SPLIT=dict(neutral=((1,1,1),(1,1,1)),warm=((1.02,.99,.98),(.93,1.0,1.05)),cold=((1.10,1.0,.93),(1.02,1.0,.98)),blood=((.90,.90,1.10),(.90,.97,1.06)),sepia=((.88,.96,1.04),(.86,.97,1.05)),deep=((1.12,1.02,.88),(1.0,1.0,1.0)))    # BGR shadows/highlights
@lru_cache(maxsize=64)
def grade_lut(con,bri,gam,black,split): return lut(con,bri,gam,black,*SPLIT[split])
@lru_cache(maxsize=16)
def sat_m(s): l=np.array([.114,.587,.299]); return (np.eye(3)*s+(1-s)*np.tile(l,(3,1))).astype(np.float32)
def grade(im,sat=1,con=1.08,bri=1,gam=1,black=.0,split='neutral'):
    if sat!=1: im=cv2.transform(im,sat_m(sat))
    return cv2.LUT(im,grade_lut(con,bri,gam,black,split))
def bloom(im,k=.35,thr=188):
    s=cv2.resize(im,(W//6,H//6),interpolation=cv2.INTER_AREA); s=cv2.subtract(s,(thr,thr,thr,0)); s=cv2.GaussianBlur(s,(0,0),9*K); s=cv2.convertScaleAbs(s,alpha=2.2); return cv2.addWeighted(im,1,cv2.resize(s,(W,H),interpolation=cv2.INTER_LINEAR),k,0)
@lru_cache(maxsize=1)
def vig():
    y,x=np.mgrid[0:H,0:W].astype(np.float32); d=np.hypot((x-W/2)/(W*.62),(y-H/2)/(H*.66)); v=1-.52*np.clip(d-.55,0,1)**1.5; return cv2.merge([(v*255).astype(np.uint8)]*3)
@lru_cache(maxsize=1)
def bed():
    y,x=np.mgrid[0:H,0:W].astype(np.float32)
    return ease(np.clip((y-H*.345)/(H*.17),0,1))*(1-.10*ease(np.clip((y-H*.66)/(H*.30),0,1))) if VERT else np.clip((y-H*.52)/(H*.36),0,1)**1.1*np.clip(1.15-x/(W*1.02),.42,1)
@lru_cache(maxsize=64)
def scrim(q): return cv2.merge([((1-bed()*q/40)*255).astype(np.uint8)]*3)
def scrimmed(im,k=1.0):
    """caption bed only as dark as this picture needs: white and red type stay readable on snow or parchment"""
    r=im[int(H*.70):int(H*.93),int(W*.04):int(W*.55)] if not VERT else im[int(H*.49):int(H*.645),int(W*.05):int(W*.86)]; L=float(cv2.mean(r)[0]*.114+cv2.mean(r)[1]*.587+cv2.mean(r)[2]*.299); return cv2.multiply(im,scrim(int(round(40*k*clamp(1-46/max(L,1),.45,.90 if not VERT else .80)))),scale=1/255)
_g=np.random.RandomState(7).normal(0,1,(1400,2200) if not VERT else (2200,1400)); _g=cv2.GaussianBlur(_g,(0,0),1.05); _g/=_g.std(); GRAIN=float(os.environ.get('GRAIN','1.7'))       # light grain: hides banding, survives compression
GP=[cv2.merge([np.clip(_g*a,0,255).astype(np.uint8)]*3) for a in(GRAIN,)][0]; GN=[cv2.merge([np.clip(-_g*a,0,255).astype(np.uint8)]*3) for a in(GRAIN,)][0]
def grain(im,f): r=np.random.RandomState(f*7919%2**31); y,x=r.randint(0,GP.shape[0]-H),r.randint(0,GP.shape[1]-W); return cv2.subtract(cv2.add(im,GP[y:y+H,x:x+W]),GN[y:y+H,x:x+W])
_rs=np.random.RandomState(11); EM=_rs.uniform(0,1,(90,7))
def embers(im,f,kind='ember',amt=1.0):
    c=np.zeros((H//2,W//2,3),np.uint8); t=f/FPS; col=(30,120,255) if kind=='ember' else (215,215,215)
    for i in range(int(90*amt)):
        a,b,v,r,p,w,g=EM[i]; y=(b-(.10+.28*v)*t)%1.0 if kind=='ember' else (b+(.05+.08*v)*t)%1.0; x=(a+.03*math.sin(t*(1+2*w)+p*6)+.05*t*(w-.3))%1.0; k=.35+.65*abs(math.sin(t*(3+4*g)+p*9)); cv2.circle(c,(int(x*W/2*8),int(y*H/2*8)),int((.5+1.5*r)*K*8),tuple(int(q*k) for q in col),-1,cv2.LINE_AA,3)
    c=cv2.addWeighted(c,1,cv2.GaussianBlur(c,(0,0),3.2*K),1.4,0); return cv2.add(im,cv2.resize(c,(W,H),interpolation=cv2.INTER_LINEAR))
def rgbsplit(im,d):
    d=int(round(d*K)); 
    if d<1: return im
    o=im.copy(); o[:,d:,2]=im[:,:-d,2]; o[:,:-d,0]=im[:,d:,0]; return o
def radial(im,a,n=6):
    acc=np.zeros((H,W,3),np.float32)
    for i in range(n): s=1+a*i/n; cv2.accumulate(cv2.warpAffine(im,np.array([[s,0,W/2*(1-s)],[0,s,(H/2 if not VERT else H*.34)*(1-s)]]),(W,H),borderMode=cv2.BORDER_REFLECT_101),acc)
    return cv2.convertScaleAbs(acc,alpha=1/n)
def glitch(im,f,a):
    r=np.random.RandomState(f); o=im.copy()
    for _ in range(int(3+7*a)): y=r.randint(0,H-8); h=r.randint(6,int(70*K)+8); d=int(r.normal()*60*a*K); o[y:y+h]=np.roll(im[y:y+h],d,1)
    return o
# ------------------------------------------------------------------ type: the date's typeface follows the period
FD=R+'/fonts/'; ERA=dict(deep=('old-standard-tt-700',1.0,0),antiq=('cinzel-900',.90,0),medi=('grenze-gotisch-900',1.16,0),press=('im-fell-double-pica-400',1.10,0),indus=('abril-fatface-400',1.0,0),war=('anton-400',1.06,2),space=('michroma-400',.74,0),now=('inter-tight-800',1.0,-3))
@lru_cache(maxsize=64)
def font(n,s): return ImageFont.truetype(FD+n+'.ttf',s)
def tw(d,s,f,tr=0): return sum(d.textlength(c,font=f)+tr for c in s)-tr if tr else d.textlength(s,font=f)
def text(d,xy,s,f,fill,tr=0,sw=0):
    if not tr: d.text(xy,s,font=f,fill=fill,anchor='ls',stroke_width=sw,stroke_fill=fill); return
    x,y=xy
    for a,c in enumerate(s): d.text((x,y),c,font=f,fill=fill,anchor='ls'); x+=d.textlength(c,font=f)+tr
WHITE,RED,DIM=(255,255,255,255),(255,92,66,255),(255,255,255,178)
SAFE=dict(top=.14,bottom=.35,side=.065,right=.14)                      # portrait: areas that phone apps cover with their own buttons and text (Meta Ads Guide, plus room for the button column)
HALO=.72
@lru_cache(maxsize=200)
def caption(date,title,sub,kind,era):
    """returns [(sprite BGRA premultiplied, x, y, delay)] ; also used by the QA script for overflow checks"""
    fn,sc,tr=ERA[era]; tr=int(tr*K); d0=ImageDraw.Draw(Image.new('RGBA',(8,8))); O=[]; c=RED if kind in('war','loss') else WHITE; sw=max(1,int(2.6*K)) if era=='space' else 1 if era=='press' else 0
    mx=W*.66 if not VERT else W*(1-SAFE['side']-SAFE['right']); x0=int(92*K) if not VERT else int(W*SAFE['side']); t2=int(2.2*K)
    def fit(txt,fname,size,trk):
        while tw(d0,txt,font(fname,size),trk)>mx: size-=1
        return size
    pl,pt=(int(12*K),int(8*K)) if not VERT else (int(70*K),int(56*K))        # room around the letters for their shadow
    def spr(s_,f,col,tr_,y,delay,sw=0):
        asc,des=f.getmetrics(); w=int(tw(d0,s_,f,tr_))+(int(60*K) if not VERT else 2*pl); h=asc+des+(int(20*K) if not VERT else 2*pt); im=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(im); b=pt+asc
        sh=Image.new('RGBA',(w,h),(0,0,0,0)); text(ImageDraw.Draw(sh),(pl,b+int(2*K)),s_,f,(0,0,0,185),tr_,sw+1); a=cv2.GaussianBlur(np.asarray(sh),(0,0),5*K); im=Image.fromarray(a)
        if VERT: ho=np.zeros((h,w,4),np.uint8); m=Image.new('L',(w,h),0); text(ImageDraw.Draw(m),(pl,b),s_,f,255,tr_,sw+int(7*K)); ho[...,3]=np.clip(cv2.GaussianBlur(np.asarray(m).astype(np.float32),(0,0),17*K)*HALO,0,255).astype(np.uint8); im=Image.alpha_composite(Image.fromarray(ho),im)      # wide soft halo: dates stay readable over bright pictures without darkening the whole frame
        text(ImageDraw.Draw(im),(pl,b),s_,f,col,tr_,sw)
        q=np.asarray(im).astype(np.float32)/255; q=np.concatenate([q[...,2::-1]*q[...,3:],q[...,3:]],2); O.append((q,x0-pl,y-b,delay))
    if not VERT:
        s=int(132*sc*K)
        while tw(d0,date,font(fn,s),tr)>mx: s-=2
        L=[date]; ts=fit(title,'inter-tight-800',int(56*K),t2); ss=int(32*K); yb=int(H-88*K); gap=int(50*K)
    else:
        top=int(168*sc*K); s=fit(date,fn,top,tr); L=[date]; w_=date.split(' ')
        if s<int(100*sc*K) and len(w_)>1:                              # long dates go on two lines instead of getting small
            best=max(((min(fit(a,fn,top,tr),fit(z,fn,top,tr)),[a,z]) for a,z in((' '.join(w_[:i]),' '.join(w_[i:])) for i in range(1,len(w_)))),key=lambda q:q[0])
            if best[0]>s*1.12: s,L=min(best[0],int(138*sc*K)),best[1]
        ts=fit(title,'inter-tight-800',int(64*K),t2); ss=fit(sub or '','inter-600',int(38*K),int(1.2*K)); yb=int(H*(1-SAFE['bottom']))-int(72*K); gap=int(60*K)
    tf=font('inter-tight-800',ts); yt=yb-(gap if sub else 0); F=font(fn,s); bb=F.getbbox(L[-1],anchor='ls'); yd=yt-int(ts*.74)-int(24*K)-max(0,bb[3]); lh=int((F.getbbox('0',anchor='ls')[3]-F.getbbox('0',anchor='ls')[1])*1.0+s*.20)
    for i,l in enumerate(L): spr(l,F,c,tr,yd-(len(L)-1-i)*lh,0,sw)
    spr(title,tf,WHITE,t2,yt,1)
    if sub: spr(sub,font('inter-600',ss),(255,255,255,225),int(1.2*K),yb,2)
    return O
@lru_cache(maxsize=400)
def tagspr(tag):
    """evidence label on its own dark plate, so it reads on snow, parchment or a crowd"""
    z=17 if not VERT else 26; f=font('jetbrains-mono-500',max(11,int(z*K))); d0=ImageDraw.Draw(Image.new('RGBA',(8,8)))
    while VERT and d0.textlength(tag,font=f)>W*(1-SAFE['side']-SAFE['right'])-24*K: z-=1; f=font('jetbrains-mono-500',int(z*K))
    w=int(d0.textlength(tag,font=f))+int(24*K); h=int((30 if not VERT else 42)*K); im=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(im); d.rounded_rectangle((0,0,w-1,h-1),int(4*K),fill=(0,0,0,128)); lab=Image.new('RGBA',(w,h),(0,0,0,0)); ImageDraw.Draw(lab).text((w/2,h/2+.5*K),tag,font=f,fill=(255,255,255,238),anchor='mm'); im=Image.alpha_composite(im,lab); q=np.asarray(im).astype(np.float32)/255; return np.concatenate([q[...,2::-1]*q[...,3:],q[...,3:]],2),w,h
def blend(im,q,x,y,a=1.0):
    h,w=q.shape[:2]; x0,y0,x1,y1=max(0,x),max(0,y),min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0 or a<=0: return
    s=q[y0-y:y1-y,x0-x:x1-x]*a; r=im[y0:y1,x0:x1].astype(np.float32); im[y0:y1,x0:x1]=np.clip(r*(1-s[...,3:])+s[...,:3]*255,0,255).astype(np.uint8)
def bigtype(im,txt,era,p):
    """footage inside giant numerals, then the camera flies through the widest point of a stroke until it fills the screen"""
    fn=ERA[era][0]; key=(txt,fn)
    if key not in _bt:
        s=100; d0=ImageDraw.Draw(Image.new('L',(8,8))); L={'1914–18':['1914–','1918'],'2026':['20','26']}.get(txt,[txt]) if VERT else [txt]
        while max(d0.textlength(l,font=font(fn,s)) for l in L)<W*.86: s+=8
        f=font(fn,s); m=Image.new('L',(W,H),0); b0=f.getbbox('0',anchor='mm'); lh=(b0[3]-b0[1])*1.09; dm=ImageDraw.Draw(m); [dm.text((W/2,H/2+(i-(len(L)-1)/2)*lh),l,font=f,fill=255,anchor='mm') for i,l in enumerate(L)]; m=np.asarray(m); d=cv2.distanceTransform((m>127).astype(np.uint8),cv2.DIST_L2,5); xx=np.abs(np.arange(W)-W/2)/W; d=d*(1-.25*xx)[None]; y,x=np.unravel_index(d.argmax(),d.shape); r=d[y,x]/(1-.25*xx[x]); _bt[key]=(m,float(x),float(y),1.06*math.hypot(W,H)/2/r)
    m,X,Y,kz=_bt[key]; q=max(0,(p-.34)/.66); k=(1+.045*min(p,.34)/.34)*math.exp(math.log(kz)*q**1.9); g=ease(min(1,q*1.25)); M=np.array([[k,0,lerp(X,W/2,g)-k*X],[0,k,lerp(Y,H/2,g)-k*Y]]); a=cv2.warpAffine(m,M,(W,H),flags=cv2.INTER_LINEAR); a=np.maximum(a,int(190*ease(clamp((p-.30)/.62))))      # the scene around the numerals fades up, so no dark gaps flicker past
    return cv2.multiply(im,cv2.merge([a.astype(np.uint8)]*3),scale=1/255)
_bt={}
# ------------------------------------------------------------------ timeline
class Shot:
    def __init__(s,src,hb,a=(.5,.5,1.0),b=(.5,.5,1.10),rot=(0,0),g=None,tag=None,start=0,rate=1.0,fx='',ez='out',tilt=None,box=None,v=None,vs=None,vm=None,vw=None): s.__dict__.update(locals()); s.n=int(hb*HB); s.g=g or {}
EV=[]; SH=[]
def event(beats,date,title,shots,sub=None,kind='feat',era='now',show=True):
    f0=EV[-1]['f1'] if EV else 0; n=int(round(beats*BEAT)); assert sum(x.n for x in shots)==n,(title,sum(x.n for x in shots),n); e=dict(f0=f0,f1=f0+n,date=date,title=title,sub=sub,kind=kind,era=era,show=show,id=len(EV),shots=shots); EV.append(e); f=f0
    for i,x in enumerate(shots): x.f0,x.f1,x.ev,x.first=f,f+x.n,e,i==0; f+=x.n; x.idx=len(SH); SH.append(x)
def shot_at(f): 
    lo,hi=0,len(SH)-1
    while lo<hi: m=(lo+hi)//2; lo,hi=(lo,m) if f<SH[m].f1 else (m+1,hi)
    return SH[lo]
def cam_at(x,u,fr=None):
    A_,B_=fr or (x.a,x.b); t=clamp(u/max(1,x.n-1)); q=dict(out=lambda t:1-(1-t)**1.9,lin=lambda t:t,io=ease,in_=lambda t:t**2)[x.ez](t); return [lerp(p,r,q) for p,r in zip(A_,B_)]+[lerp(*x.rot,q)]
def picture(x,f):
    """source pixels -> screen for shot x at absolute (float) frame f, including pulses, punch-in and shake"""
    u=f-x.f0; ds,w=last_hit(int(f)); d=section(int(f)); amp=(.011*w if d is None else .052)*x.g.get('pulse',1); pz=1+amp*math.exp(-(ds+(f-int(f)))/3.6); pn=1+(.075 if d is None else .12)*x.g.get('punch',1)*math.exp(-u/2.1)
    sh=(0 if d is None else 1)*x.g.get('shake',1)+x.g.get('shk',0); e=math.exp(-ds/4.2)*sh*K; dx=26*e*math.sin(f*2.9+1); dy=20*e*math.cos(f*3.7); rt=.7*e/K*math.sin(f*2.3)
    wh=0,0
    if 'whipL' in x.fx and u<5: wh=(W*1.1*(1-u/5)**2.2,0)
    if 'whipR' in x.fx and u<5: wh=(-W*1.1*(1-u/5)**2.2,0)
    if 'whipU' in x.fx and u<5: wh=(0,H*1.2*(1-u/5)**2.2)
    if 'whipD' in x.fx and u<5: wh=(0,-H*1.2*(1-u/5)**2.2)
    nx=SH[x.idx+1] if x.idx+1<len(SH) else None; r=x.n-u
    if nx is not None and r<=3 and 'whip' in nx.fx: q=((3-r)/3)**2*.55; wh=(-W*q,0) if 'whipL' in nx.fx else (W*q,0) if 'whipR' in nx.fx else (0,-H*q) if 'whipU' in nx.fx else (0,H*q)
    return pz*pn,dx+wh[0],dy+wh[1],rt
def render_shot(x,f):
    kind,name=(x.vs if VERT and x.vs else x.src).split(':',1); u=f-x.f0; hh,fr=H,(x.v if VERT and x.v else None)
    if kind=='img':
        p=find(name); im0=load(p); 
        if x.box: h,w=im0.shape[:2]; im0=im0[int(x.box[1]*h):int(x.box[3]*h),int(x.box[0]*w):int(x.box[2]*w)]
        ih,iw=im0.shape[:2]; hh,fa,fb=vframe(x,iw,ih) if VERT else (H,x.a,x.b); fr=(fa,fb); zm=max(fa[2],fb[2])*1.10; sc=max(W/iw,hh/ih)*zm
        key=(p,x.box,round(sc,3)); 
        if key not in _pl:
            if len(_pl)>3: _pl.pop(next(iter(_pl)))
            if sc<.97: pl=cv2.resize(im0,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA)
            elif sc>1.12: q=min(sc,2.4); pl=cv2.resize(im0,None,fx=q,fy=q,interpolation=cv2.INTER_CUBIC); pl=cv2.addWeighted(pl,1.5,cv2.GaussianBlur(pl,(0,0),1.2*q**.5),-.5,0)
            else: pl=im0
            _pl[key]=pl
        pl=_pl[key]
    elif kind=='seq':
        i=int(round(x.start+u*x.rate)); pl=seq_frame(name,i)
        if 'lift' in x.g: c,w,a=x.g['lift']; pl=cv2.convertScaleAbs(pl,alpha=1+a*math.exp(-((i-c)/w)**2))      # evens out a dip in the render's exposure
    elif kind=='vid': pl=vid_frame(name,int(x.start+u*x.rate))
    elif kind=='black': return np.zeros((H,W,3),np.uint8)
    elif kind=='grid': pl=grid_plate()
    ih,iw=pl.shape[:2]
    def M(ff):
        cx,cy,z,r=cam_at(x,ff-x.f0,fr); k,dx,dy,rt=picture(x,ff); base=SEQ_BASE if kind in('seq','vid') else 1.0; return matrix(iw,ih,cx,cy,max(1.0,z)*base*k,r+rt,dx,dy,hh=hh)
    a,b=M(f-.24),M(f+.24); c=np.array([[0,0,1],[W,0,1],[0,H,1],[W,H,1.]]).T; inv=cv2.invertAffineTransform(M(f)); P=inv@c; P=np.vstack([P,np.ones(4)]); disp=np.abs(a@P-b@P).max(); n=int(clamp(disp/3.5,1,12))
    o=warp_mb(pl,[M(f+q) for q in np.linspace(-.24,.24,n)] if n>1 else [M(f)]); return melt(o,x.g.get('tail',0),max(0,round(WIN-hh/H,3))) if VERT and kind=='img' and hh<H else o
_pl={}
@lru_cache(maxsize=1)
def grid_plate():
    """every war in the film at once"""
    L=[x for x in SH if x.ev['kind']=='war' and x.src.startswith('img') and x.ev['f0']<270*BEAT]; seen=[]; 
    for x in L:
        if x.src not in [q.src for q in seen]: seen.append(x)
    n=24; seen=[seen[int(i*len(seen)/n)] for i in range(n)] if len(seen)>=n else (seen*3)[:n]; c,r=(6,4) if not VERT else (4,6); cw,ch=W//c*1,H//r; o=np.zeros((ch*r,cw*c,3),np.uint8)
    for i,x in enumerate(seen):
        im=load(find(x.src[4:])); h,w=im.shape[:2]; k=max(cw/w,ch/h)*1.05; im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); y0,x0=int((im.shape[0]-ch)*x.a[1]),int((im.shape[1]-cw)*x.a[0]); o[(i//c)*ch:(i//c+1)*ch,(i%c)*cw:(i%c+1)*cw]=cv2.transform(im[y0:y0+ch,x0:x0+cw],sat_m(.15))
        cv2.rectangle(o,((i%c)*cw,(i//c)*ch),((i%c+1)*cw,(i//c+1)*ch),(8,8,8),max(2,int(5*K)))
    return o
def frame(f):
    x=shot_at(f); e=x.ev; u=f-x.f0; d=section(f); ds,_=last_hit(f); im=render_shot(x,f)
    if x.fx and 'earth' in x.fx: im=earth_mix(im,x,f)
    g={k:v for k,v in x.g.items() if k in('sat','con','bri','gam','black','split')}; im=grade(im,**{**dict(sat=1.05,con=1.12,split='neutral'),**g})
    if x.g.get('bloom',1): im=bloom(im,.24*x.g.get('bloom',1))
    if x.g.get('emb'): im=embers(im,f,'ember',x.g['emb'])
    if x.g.get('dust'): im=embers(im,f,'dust',x.g['dust'])
    hit=1.0 if x.first else .55
    if u<3 and x.g.get('punch',1) and 'soft' not in x.fx: im=radial(im,(.10 if d is not None else .055)*hit*(1-u/3))
    sp=(15 if d is not None else 7)*hit*math.exp(-u/1.7)*(x.g.get('punch',1)); im=rgbsplit(im,sp) if sp>1 else im
    if 'glitch' in x.fx and u<5: im=glitch(im,f,1-u/5)
    if d is not None and ds<2 and 'soft' not in x.fx: im=glitch(im,f,.35)
    im=cv2.multiply(im,vig(),scale=1/255)
    fl=x.g.get('flash',0)*math.exp(-u/2.4)
    if fl>.02: im=cv2.addWeighted(im,1-fl,np.full_like(im,255),fl,0)
    bg=big_of(e); quiet=bg is not None and f-e['f0']<bg[2]-2          # giant numerals own the screen first, the caption follows
    if e['show'] and 'notext' not in x.fx and not quiet: im=scrimmed(im)
    elif VERT and quiet and x.first: im=scrimmed(im,ease(clamp(((u+1)/bg[2]-.34)/.42)))          # portrait: the caption's shading arrives during the fly-through, not with a jump after it
    if bg is not None and x.first and u<bg[2]: im=bigtype(im,bg[0],bg[1],(u+1)/bg[2])
    if 'fadein' in x.fx: im=cv2.convertScaleAbs(im,alpha=min(1,(u+1)/10))
    bl=int(x.g.get('cutblack',0)); 
    if bl and x.n-u<=bl: im[:]=0
    im=grain(im,f)
    if e['show'] and 'notext' not in x.fx and not quiet and not (bl and x.n-u<=bl):
        t=f-e['f0']-(bg[2]-2 if bg else 0)
        pv=EV[e['id']-1] if e['id'] else None; same=pv is not None and (pv['date'],pv['title'],bool(pv['sub']))==(e['date'],e['title'],bool(e['sub']))     # unchanged lines carry straight on across the cut
        for q,X,Y,dl in caption(e['date'],e['title'],e['sub'],e['kind'],e['era']): v=1.0 if same and dl<2 else clamp((t-dl+1)/3); blend(im,q,X-int((1-out3(v))*34*K),Y,out3(v))
        tg=x.tag or A.get(name_of(x),{}).get('tag')
        if tg: q,w,h=tagspr(tg); blend(im,q,int(W-w-34*K) if not VERT else int(W*SAFE['side']),int(H-52*K) if not VERT else int(H*(1-SAFE['bottom']))-h,min(1,(u+1)/3))
    return im
def big_of(e):
    """(text, era, frames) if this event opens with giant numerals"""
    x=e['shots'][0]; 
    if 'big:' not in x.fx: return None
    t,er,n=x.fx.split('big:')[1].split(';')[0].split(','); return t,er,int(n)
def name_of(x): return x.src.split(':',1)[1]
_e={}
SEQ_BASE=1.035                                                            # 3D sequences are drawn 3.5 % oversize so shakes never show an edge
REND=(436 if not VERT else 1920/36*50/math.sqrt(7.1**2-1))*SEQ_BASE*K; CYL=H/2 if not VERT else H*(.5-.155*SEQ_BASE)                                                       # on-screen radius shared by the crowd disc, the Earth photo and the opening cell
MIXF=16                                                                   # frames of dissolve, crowd -> photograph
def earth_mix(im,x,f):
    """crowd disc -> the crew's photograph -> hold at exactly the opening cell's size (seamless loop)"""
    if 'p' not in _e:
        cx,cy,rad=[float(v) for v in open(R+'/media/earthdisc.txt').read().split()]; ph=cv2.imread(R+'/media/nasa/art002e000192_orig.jpg'); hh,ww=ph.shape[:2]; yy,xx=np.mgrid[0:hh:4,0:ww:4]; m=np.clip(1.14-np.hypot(xx-cx,yy-cy)/rad,0,.10)/.10; m=cv2.resize(m.astype(np.float32),(ww,hh)); ph=cv2.convertScaleAbs(ph.astype(np.float32)*m[...,None])
        q=min(1.0,1.15*REND/rad); _e['p']=(cv2.resize(ph,None,fx=q,fy=q,interpolation=cv2.INTER_AREA),cx*q,cy*q,rad*q)
    ph,cx,cy,rad=_e['p']; u=f-x.f0; k=REND/rad*picture(x,f)[0]; M=np.array([[k,0,W/2-k*cx],[0,k,CYL-k*cy]]); pl=cv2.warpAffine(ph,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT); t=ease(clamp((u+1)/MIXF)); return pl if t>=1 else cv2.addWeighted(im,1-t,pl,t,0)
def go(a,b,out,crf='15',preset='veryfast'):
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-preset',preset,'-crf',crf,'-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv','-g','60','-bf','2','-threads','1','-video_track_timescale','30000',out],stdin=subprocess.PIPE)
    for f in range(a,b): p.stdin.write(frame(f).tobytes())
    p.stdin.close(); assert p.wait()==0
