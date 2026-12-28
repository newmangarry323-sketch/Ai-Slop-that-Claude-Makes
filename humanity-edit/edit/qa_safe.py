"""portrait only: every caption and evidence label must stay clear of the areas phone apps cover (top 14 %, bottom 35 %, 6 % at the left, 14 % at the right for the button column)"""
from timeline import *
assert VERT,'run with SIZE=1080x1920'
bad=0; ys=[]; small=[]
for e in EV:
    if not e['show']: continue
    B=[]
    for q,X,Y,_ in caption(e['date'],e['title'],e['sub'],e['kind'],e['era']):
        a=q[...,3]*(q[...,:3].max(2)>.35); r,c=np.where(a>.5); B.append((X+c.min(),Y+r.min(),X+c.max(),Y+r.max()))      # the letters themselves, without their soft shadow
    T=[t for t in {x.tag or A.get(name_of(x),{}).get('tag') for x in e['shots']} if t]
    for t in T: _q,w,h=tagspr(t); x0=int(W*SAFE['side']); y0=int(H*(1-SAFE['bottom']))-h; B.append((x0,y0,x0+w,y0+h))
    l,t,r,b=min(q[0] for q in B),min(q[1] for q in B),max(q[2] for q in B),max(q[3] for q in B); ys.append(t/H)
    if l<W*.06 or r>W*(1-SAFE['right'])+1 or t<H*SAFE['top'] or b>H*(1-SAFE['bottom'])+1: bad+=1; print('OUTSIDE',e['date'],e['title'],[round(v) for v in(l,t,r,b)])
    L=sorted(B[:len(B)-len(T)],key=lambda q:q[1])
    for p,q in zip(L,L[1:]):
        if q[1]<p[3]-2: bad+=1; print('OVERLAP',e['date'],e['title'],p,q)
    if T and L[-1][3]>int(H*(1-SAFE['bottom']))-tagspr(T[0])[2]: bad+=1; print('TAG TOUCHES CAPTION',e['date'],e['title'])
print('captions',len(ys),'| problems',bad,'| highest caption starts at %.1f %% of the height'%(100*min(ys)),'| smallest label',min(next(z for z in range(40,5,-1) if font('jetbrains-mono-500',z).getlength(t)<=W*(1-SAFE['side']-SAFE['right'])-24*K) if font('jetbrains-mono-500',26).getlength(t)>W*(1-SAFE['side']-SAFE['right'])-24*K else 26 for x in SH for t in [x.tag or A.get(name_of(x),{}).get('tag')] if t),'px')
