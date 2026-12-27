"""Blender side: dressed, animated people + period props."""
from lib3d import *; from human import *; import numpy as np, random
def mesh_obj(name,co,fa,m=None,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(c) for c in co],[],[tuple(f) for f in fa]); me.update()
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def noise_mat(name,c1,c2,scale=8,rough=.8,metal=0,bump=.2,detail=6):
    m=mat(name,c1,rough,metal); t=m.node_tree; b=t.nodes['Principled BSDF']; n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail
    r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(*c1,1); r.color_ramp.elements[1].color=(*c2,1); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.68
    co=t.nodes.new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'],n.inputs['Vector']); t.links.new(n.outputs['Fac'],r.inputs['Fac']); t.links.new(r.outputs['Color'],b.inputs['Base Color'])
    if bump: u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=.02; t.links.new(n.outputs['Fac'],u.inputs['Height']); t.links.new(u.outputs['Normal'],b.inputs['Normal'])
    return m
FLAGS={'light':False}
class Garment:
    """faces of a helper group chosen by rest height u (0 floor..1 crown) and body part, pushed out along normals"""
    TORSO=['Hips','LowerBack','Spine','Spine1','Neck','LHipJoint','RHipJoint','LeftShoulder','RightShoulder']
    ARMS=['LeftArm','LeftForeArm','RightArm','RightForeArm']; LEGS=['LeftUpLeg','RightUpLeg','LeftLeg','RightLeg']
    def __init__(s,h,group,lo,hi,parts=None,out=.01,flare=0,scalp=False):
        V=h.V; F=[f for f in base()[1][group]]; B=np.unique(np.array(base()[1]['body']).ravel()); y0,y1=V[B,1].min(),V[B,1].max(); u=(V[:,1]-y0)/(y1-y0)
        ok=np.ones(len(V),bool)
        if parts: ok=h.W[:,[h.names.index(p) for p in parts]].sum(1)>.5
        if scalp or (group=='body' and lo>.9 and parts and 'Head' in parts):   # hairline: everything above/behind a tilted plane from brow to nape, never the face or ears
            H=V[B]; zf=H[(H[:,1]-y0)/(y1-y0)>.9][:,2].max(); zb=H[(H[:,1]-y0)/(y1-y0)>.9][:,2].min(); q=(V[:,2]-zb)/(zf-zb); ok&=(u>.905+.062*np.clip(q,0,1)**.8)
        s.F=[f for f in F if all(lo<=u[i]<=hi and ok[i] for i in f)]; s.idx=np.unique(np.array([i for f in s.F for i in f])); mp={a:b for b,a in enumerate(s.idx)}; s.f=[[mp[i] for i in f] for f in s.F]; s.out=out; s.flare=flare; s.u=u[s.idx]
        tri=np.array([(f[0],f[1],f[2]) for f in s.f]+[(f[0],f[2],f[3]) for f in s.f if len(f)==4]); s.tri=tri; s.hi=hi; s.lo=lo; s.sm=0; s.ed=np.unique(np.sort(np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]),1),axis=0); s.dg=np.maximum(np.bincount(s.ed.ravel(),minlength=len(s.idx)),1)[:,None]
    def co(s,v):
        c=v[s.idx]; n=np.zeros_like(c); a=np.cross(c[s.tri[:,1]]-c[s.tri[:,0]],c[s.tri[:,2]]-c[s.tri[:,0]])
        for k in range(3): np.add.at(n,s.tri[:,k],a)
        n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; w=s.out+s.flare*(s.hi-s.u)/(s.hi-s.lo+1e-9); c=c+n*w[:,None]
        for _ in range(s.sm):      # cloth bridges hollows instead of clinging to the body
            a=np.stack([np.bincount(s.ed[:,0],c[s.ed[:,1],k],len(c))+np.bincount(s.ed[:,1],c[s.ed[:,0],k],len(c)) for k in range(3)],1)/s.dg; c=c+.6*(a-c)
        return c
class Curls:
    def __init__(s,cap,r=.0105,seed=0):
        s.cap=cap; q=[(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)]; T_=[(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)]; n=len(cap.idx)+len(cap.f); rs=np.random.RandomState(seed); s.o=np.array(q)[None]*(r*rs.uniform(.8,1.35,(n,1,1))); s.f=[tuple(6*k+a for a in t) for k in range(n) for t in T_]; s.fi=[np.array(f) for f in cap.f]; m=max(len(f) for f in cap.f); s.F4=np.array([list(f)+[f[-1]]*(m-len(f)) for f in cap.f])
    def co(s,v): c=s.cap.co(v); C=np.concatenate([c,c[s.F4].mean(1)]); return (C[:,None]+s.o).reshape(-1,3)
class Person:
    def __init__(s,motion,skin,garments=(),start=0,speed=1,aim=None,lean=0,hair=None,coll=None,**kw):
        s.h=Human(motion,**kw); s.start,s.speed,s.aim,s.lean=start,speed,aim,lean; s.kw=kw
        B=base()[1]; F=B['body']+B['helper-l-eye']+B['helper-r-eye']; s.bi=np.unique(np.array(F).ravel()); mp=np.full(len(s.h.V),-1); mp[s.bi]=np.arange(len(s.bi)); F=[[mp[i] for i in f] for f in F]
        v=s.at(0); s.objs=[]; s.root=bpy.data.objects.new('person',None); bpy.context.collection.objects.link(s.root)
        s.body=mesh_obj('body',v[s.bi],F,skin); s.g=[]
        for gt in garments:
            (grp,lo,hi,parts,out,flare,m)=gt[:7]; g=Garment(s.h,grp,lo,hi,parts,out,flare); g.sm=gt[7] if len(gt)>7 else 0; o=mesh_obj('cloth',g.co(v),g.f,m); s.g.append((g,o))
        if hair:
            g=Garment(s.h,'body',.885,1.2,['Head','Neck1'],.005,0,scalp=True); s.g.append((g,mesh_obj('hair',g.co(v),g.f,hair))); c=Curls(g); s.g.append((c,mesh_obj('curls',c.co(v),c.f,hair)))
        for o in [s.body]+[o for _,o in s.g]: o.parent=s.root
        s.props=[]
    def at(s,t):
        """vertices at time t seconds, travel starts at origin, heading -> +y"""
        f=1+s.start+t*120*s.speed; v=s.h.pose(f,aim=s.aim,lean=s.lean,ik=getattr(s,'ik',None))
        if not hasattr(s,'R'):
            T=s.h.m['T']; a=s.h.m['X'][min(T-1,s.start+1),0]; b=s.h.m['X'][min(T-1,s.start+140),0]; d=np.array([b[0]-a[0],-(b[2]-a[2])]); 
            if np.linalg.norm(d)<3: fw=s.h.yaw@np.array([0,0,1.]); d=np.array([fw[0],-fw[2]])
            d/=np.linalg.norm(d); s.R=np.array([[d[1],-d[0],0],[d[0],d[1],0],[0,0,1]]); s.O=np.array([a[0]*s.h.k*.1,-a[2]*s.h.k*.1,0])
        s.v=(v-s.O)@s.R.T; return s.v
    def raw(s,L): q=np.array(L,float)@s.R+s.O; return np.array([q[0],q[2]+(s.h.floor or 0),-q[1]])*10      # local metres -> skeleton space
    def rawdir(s,d): q=np.array(d,float)@s.R; return np.array([q[0],q[2],-q[1]])
    def reach(s,t,targets):
        """targets(centre, shoulders)-> {side:(wrist xyz, pole)} in local metres (x right, y ahead, z up)"""
        s.ik=None; v=s.at(t); c=v[s.bi].mean(0); sh={d:s.bone(d+'Arm')[0] for d in('Left','Right')}; s.ik={d:(s.raw(w),s.rawdir(po)) for d,(w,po) in targets(c,sh).items()}
    def bone(s,n):
        p,Q=s.h.bone(n); return s.R@(p-s.O),s.R@Q
    def attach(s,o,bone,M,upright=False): o.parent=s.root; s.props.append((o,bone,M,upright))
    def update(s,t):
        if FLAGS['light'] and hasattr(s,'v'): return
        v=s.at(t); s.body.data.vertices.foreach_set('co',v[s.bi].ravel()); s.body.data.update()
        for g,o in s.g: o.data.vertices.foreach_set('co',g.co(v).ravel()); o.data.update()
        for o,b,M,up in s.props:
            p,Q=s.bone(b); W=np.eye(4); W[:3,:3]=np.eye(3) if up else Q; W[:3,3]=p; o.matrix_local=Matrix((W@M).tolist())
    def place(s,x=0,y=0,z=0,yaw=0,scale=1): s.root.location=(x,y,z); s.root.rotation_euler=(0,0,math.radians(yaw)); s.root.scale=(scale,)*3
def T(x=0,y=0,z=0,rx=0,ry=0,rz=0):
    M=np.eye(4); M[:3,:3]=np.array(Euler([math.radians(a) for a in (rx,ry,rz)]).to_matrix()); M[:3,3]=(x,y,z); return M
def lathe(name,prof,m,n=32,sx=1,sy=1):
    co=[(r*math.cos(2*math.pi*i/n)*sx,r*math.sin(2*math.pi*i/n)*sy,z) for r,z in prof for i in range(n)]; f=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for k in range(len(prof)-1) for i in range(n)]
    return mesh_obj(name,co,f,m)
def rod(name,L,r,m,tip=None,tipm=None):
    o=lathe(name,[(0,-L/2),(r,-L/2),(r,L/2),(0,L/2)],m,10)
    if tip: t=lathe(name+'tip',[(0,L/2+tip),(r*2.1,L/2+tip*.35),(r*.9,L/2)],tipm or m,8,1,.35); t.parent=o
    return o
def join(obs,name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); obs[0].name=name; return obs[0]
