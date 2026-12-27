"""CC0 MakeHuman/MPFB body + CMU motion capture -> skinned vertex animation (numpy only). World: metres, z up, facing -y."""
import json,gzip,os,re,subprocess,numpy as np
R=os.environ.get('HUM',os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D=os.environ.get('MPFB_DATA',R+'/ext/mpfb2/src/mpfb/data')+'/'
_c={}
def base():
    if 'b' in _c: return _c['b']
    V=[];G={};F={};g=None
    for l in open(D+'3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g=l[2:].strip(); F.setdefault(g,[])
        elif l.startswith('f '): F[g].append([int(p.split('/')[0])-1 for p in l.split()[1:]])
    _c['b']=(np.array(V,np.float64),F); return _c['b']
def target(rel):
    k='t'+rel
    if k not in _c:
        I=[];X=[]
        for l in gzip.open(D+'targets/macrodetails/'+rel+'.target.gz','rt'):
            p=l.split()
            if len(p)==4 and p[0].isdigit(): I.append(int(p[0])); X.append([float(x) for x in p[1:]])
        _c[k]=(np.array(I,int),np.array(X,float).reshape(-1,3))
    return _c[k]
def body(gender='male',age='young',race=(1,0,0),muscle=.5,weight=.5):
    """race = (african, asian, caucasian) weights; muscle/weight 0..1 (0.5 average). y-up decimetres."""
    V=base()[0].copy(); s=sum(race)
    def add(r,w):
        if w>1e-3: i,x=target(r); V[i]+=w*x
    for n,w in zip(('african','asian','caucasian'),race): add(f'{n}-{gender}-{age}',w/s)
    def tri(v,lo,hi): return {'min'+lo:max(0,1-2*v),'average'+lo:1-abs(2*v-1),'max'+lo:max(0,2*v-1)}
    for m,wm in tri(muscle,'muscle',0).items():
        for q,wq in tri(weight,'weight',0).items(): add(f'universal-{gender}-{age}-{m}-{q}',wm*wq)
    return V
def rig(V):
    b=json.load(open(D+'rigs/standard/rig.cmu_mb.json')); b=b.get('bones',b); F=base()[1]; J={}
    def pos(e):
        s=e['strategy']
        if s=='CUBE': return V[np.unique(np.array(F[e['cube_name']]).ravel())].mean(0)
        if s=='VERTEX': return V[e['vertex_index']]
        if s=='MEAN': return V[e['vertex_indices']].mean(0)
        raise ValueError(s)
    for n,e in b.items(): J[n]=(pos(e['head']),pos(e['tail']),e['parent'])
    return J
def weights(nv,names):
    if 'w' not in _c:
        W=np.zeros((nv,len(names))); d=json.load(open(D+'rigs/standard/weights.cmu_mb.json'))['weights']
        for k,L in d.items():
            if k in names:
                a=np.array(L); W[a[:,0].astype(int),names.index(k)]=a[:,1]
        s=W.sum(1); W[s==0,names.index('Hips')]=1; W/=W.sum(1,keepdims=True); _c['w']=W
    return _c['w']
def bvh(name):
    k='m'+name
    if k in _c: return _c[k]
    f=os.environ.get('CMU_MOCAP',R+'/ext/cmu-mocap')+f'/data/{int(name.split("_")[0]):03d}/{name}.bvh'      # github.com/una-dinosauria/cmu-mocap
    N=[];P=[];O=[];C=[];st=[];L=open(f).read().split('\n'); i=0
    while 'MOTION' not in L[i]:
        w=L[i].split(); i+=1
        if not w: continue
        if w[0] in('ROOT','JOINT'): N.append(w[1]); P.append(st[-1] if st else -1); st.append(len(N)-1)
        elif w[0]=='End': N.append(N[st[-1]]+'_end'); P.append(st[-1]); st.append(len(N)-1); C.append([])
        elif w[0]=='OFFSET': O.append([float(x) for x in w[1:]])
        elif w[0]=='CHANNELS': C.append(w[2:])
        elif w[0]=='}': st.pop()
    n=int(L[i+1].split()[1]); M=np.array([[float(x) for x in l.split()] for l in L[i+3:i+3+n] if l.strip()])
    # re-associate channels in order (End sites have none)
    chan={}; q=0
    for j,nm in enumerate(N): chan[j]=C[j]; 
    def rot(ax,d):
        a=np.radians(d); c,s=np.cos(a),np.sin(a); z=np.zeros_like(a); o=np.ones_like(a)
        return np.stack({'X':[o,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,o,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,o]}[ax],-1).reshape(-1,3,3)
    T=len(M); G=np.zeros((T,len(N),3,3)); X=np.zeros((T,len(N),3)); O=np.array(O)
    for j in range(len(N)):
        r=np.broadcast_to(np.eye(3),(T,3,3)); p=np.broadcast_to(O[j],(T,3)).copy()
        for c in chan[j]:
            if c.endswith('position'): p[:,'XYZ'.index(c[0])]+=M[:,q]
            else: r=r@rot(c[0],M[:,q])
            q+=1
        if P[j]<0: G[:,j]=r; X[:,j]=p
        else: G[:,j]=G[:,P[j]]@r; X[:,j]=X[:,P[j]]+np.einsum('tab,tb->ta',G[:,P[j]],p)
    _c[k]=dict(N=N,P=P,O=O,G=G,X=X,T=T); return _c[k]
def align(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b
    if c<-.9999: return -np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
class Human:
    def __init__(s,motion,**kw):
        s.V=body(**kw); s.J=rig(s.V); s.names=list(s.J); s.W=weights(len(s.V),s.names); s.m=bvh(motion); m=s.m; N=m['N']
        al={'LeftHandFinger1':'LeftHandIndex1','RightHandFinger1':'RightHandIndex1'}; s.map=[N.index(al.get(n,n)) for n in s.names]
        rest=np.zeros((len(N),3)); 
        for j in range(len(N)): rest[j]=m['O'][j]+(rest[m['P'][j]] if m['P'][j]>=0 else 0)
        s.A=[]
        for n,j in zip(s.names,s.map):
            h,t,_=s.J[n]; kids=[k for k in range(len(N)) if m['P'][k]==j]; A=np.eye(3)
            if kids and re.search('Leg|Arm|Hand|Finger|Thumb|Foot|Toe',n):
                ds=rest[kids[0]]-rest[j]; dt=t-h
                if re.search('Foot|Toe',n): ds=ds*[1,0,1]; dt=dt*[1,0,1]
                if np.linalg.norm(ds)>1e-6 and np.linalg.norm(dt)>1e-6: A=align(dt,ds)
            s.A.append(A)
        leg=lambda f:f
        hs=rest[N.index('LeftUpLeg')][1]-rest[N.index('LeftFoot')][1]; ht=s.J['LeftUpLeg'][0][1]-s.J['LeftFoot'][0][1]; s.k=ht/hs
        order=[];
        while len(order)<len(s.names):
            for i,n in enumerate(s.names):
                p=s.J[n][2]
                if i not in order and (p=='' or s.names.index(p) in order): order.append(i)
        s.order=order; s.floor=None
        s.floor=0; Y=[s.pose(f)[:,2].min() for f in np.linspace(m['T']*.1,m['T']*.95,9).astype(int)]; s.floor=np.percentile(Y,25)
    def pose(s,f,extra=None,inplace=False,aim=None,lean=0,ik=None):
        """vertices at mocap frame f (120 fps), metres, z-up. extra: {bone: 3x3 world pre-rotation}"""
        m=s.m; f=float(np.clip(f,1,m['T']-1.001)); a=int(f); G=m['G'][a]; X=m['X'][a]*(1-(f-a))+m['X'][a+1]*(f-a) if a+1<m['T'] else m['X'][a]
        H=np.array([s.J[n][0] for n in s.names]); Q=np.zeros((len(s.names),3,3)); p=np.zeros((len(s.names),3))
        ex={}
        for i in s.order:
            n=s.names[i]; par=s.J[n][2]; g=G[s.map[i]]@s.A[i]; e=ex.get(par,np.eye(3)) if par else np.eye(3)
            if extra and n in extra: e=e@extra[n]
            ex[n]=e; Q[i]=e@g
            if n=='Hips':
                fw=Q[i]@np.array([0,0,1.]); yaw=np.arctan2(fw[0],fw[2]); c,z=np.cos(yaw),np.sin(yaw); s.yaw=np.array([[c,0,z],[0,1,0],[-z,0,c]])
            if lean and n in('LowerBack','Spine','Spine1','Neck','Neck1','Head'):
                a=np.radians(lean)*(1 if n!='Head' else .4); Q[i]=s.yaw@np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]])@s.yaw.T@Q[i]
            p[i]=X[s.map[i]]*s.k if not par else p[s.names.index(par)]+Q[s.names.index(par)]@(H[i]-H[s.names.index(par)])
            if aim and n in aim:   # direction in body space: x=left, y=up, z=forward ; optional second vector = twist reference
                h,t,_=s.J[n]; d=np.array(aim[n],float); Q[i]=s.yaw@align(t-h,d)
            if ik and n[:5].rstrip('A')[:4] in('Left','Righ') and n in('LeftArm','RightArm','LeftForeArm','RightForeArm'):
                sd='Left' if n.startswith('Left') else 'Right'
                if sd in ik:       # two-bone IK: wrist reaches ik[side]=(wrist target, pole direction), raw y-up decimetres
                    W,pole=ik[sd]; e=s.names.index(sd+'ForeArm'); w=s.names.index(sd+'Hand')
                    if n==sd+'Arm':
                        l1=np.linalg.norm(H[e]-H[i]); l2=np.linalg.norm(H[w]-H[e]); v=W-p[i]; L=min(np.linalg.norm(v),.995*(l1+l2)); v=v/np.linalg.norm(v); c=(l1*l1+L*L-l2*l2)/(2*l1*L); po=pole-v*(pole@v); po/=np.linalg.norm(po); s._el=p[i]+l1*(c*v+np.sqrt(max(0,1-c*c))*po); s._wr=p[i]+L*v; Q[i]=s.yaw@align(s.yaw.T@(H[e]-H[i]) if 0 else H[e]-H[i],s.yaw.T@(s._el-p[i]))
                    else: Q[i]=s.yaw@align(H[w]-H[i],s.yaw.T@(s._wr-p[i]))
        tt=p-np.einsum('bij,bj->bi',Q,H); M=s.W.astype(np.float32)@np.concatenate([Q.reshape(-1,9),tt],1).astype(np.float32); v=np.einsum('vij,vj->vi',M[:,:9].reshape(-1,3,3),s.V.astype(np.float32)).astype(np.float64)+M[:,9:]
        s.lastQ=Q; s.lastp=p
        if inplace: r=X[0]*s.k*[1,0,1]; v=v-r; s.lastp=p-r
        out=np.stack([v[:,0],-v[:,2],v[:,1]],1)*.1; out[:,2]-=s.floor or 0; return out
    def bone(s,n):
        """(head position, 3x3 world rotation) of a bone after the last pose(), metres z-up"""
        i=s.names.index(n); C=np.array([[1,0,0],[0,0,-1],[0,1,0]]); p=C@s.lastp[i]*.1; p[2]-=s.floor; return p,C@s.lastQ[i]@C.T
def faces(*groups):
    F=base()[1]; return [f for g in groups for f in F[g]]
