"""environment pieces shared by the scenes"""
from kit import *
SI='si3d/'; TEX=NASA+'Images and Textures/'
SC={}
MB={}
def scene(name,frames,spp=16,mb=.5):
    def d(f): SC[name]=(f,frames,spp); MB[name]=mb; return f
    return d
def nd(t,k,**kw):
    n=t.nodes.new('ShaderNode'+k)
    for a,v in kw.items(): setattr(n,a,v)
    return n
def sky(sun=(0,-1,.12),hor=(1,.45,.15),zen=(.05,.07,.2),low=None,suncol=(1,.8,.5),disc=.9994,glow=30,gstr=.8,dstr=60,power=.45,strength=1):
    """gradient sky with sun disc and glow. sun = direction towards the sun"""
    w=bpy.context.scene.world; t=w.node_tree; t.nodes.clear(); out=nd(t,'OutputWorld'); bg=nd(t,'Background'); bg.inputs[1].default_value=strength; g=nd(t,'NewGeometry'); s=nd(t,'SeparateXYZ'); inv=nd(t,'VectorMath',operation='SCALE'); inv.inputs[3].default_value=-1
    t.links.new(g.outputs['Incoming'],inv.inputs[0]); t.links.new(inv.outputs[0],s.inputs[0])
    m=nd(t,'Math',operation='ABSOLUTE'); t.links.new(s.outputs['Z'],m.inputs[0]); p=nd(t,'Math',operation='POWER'); p.inputs[1].default_value=power; t.links.new(m.outputs[0],p.inputs[0])
    mx=nd(t,'Mix',data_type='RGBA'); mx.inputs[6].default_value=(*hor,1); mx.inputs[7].default_value=(*zen,1); t.links.new(p.outputs[0],mx.inputs['Factor'])
    d=Vector(sun).normalized(); dot=nd(t,'VectorMath',operation='DOT_PRODUCT'); dot.inputs[1].default_value=d; t.links.new(inv.outputs[0],dot.inputs[0]); cl=nd(t,'Math',operation='MAXIMUM'); cl.inputs[1].default_value=0; t.links.new(dot.outputs['Value'],cl.inputs[0])
    gl=nd(t,'Math',operation='POWER'); gl.inputs[1].default_value=glow; t.links.new(cl.outputs[0],gl.inputs[0]); gs=nd(t,'Math',operation='MULTIPLY'); gs.inputs[1].default_value=gstr; t.links.new(gl.outputs[0],gs.inputs[0])
    dk=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); dk.inputs[1].default_value=disc-.0002; dk.inputs[2].default_value=disc+.0002; dk.inputs[4].default_value=dstr; t.links.new(cl.outputs[0],dk.inputs[0]); ad=nd(t,'Math',operation='ADD'); t.links.new(gs.outputs[0],ad.inputs[0]); t.links.new(dk.outputs[0],ad.inputs[1])
    sc=nd(t,'VectorMath',operation='SCALE'); sc.inputs[0].default_value=suncol; t.links.new(ad.outputs[0],sc.inputs[3]); a=nd(t,'VectorMath',operation='ADD'); t.links.new(mx.outputs[2],a.inputs[0]); t.links.new(sc.outputs[0],a.inputs[1]); t.links.new(a.outputs[0],bg.inputs[0]); t.links.new(bg.outputs[0],out.inputs[0])
def stars(strength=1.2,rot=0):
    w=bpy.context.scene.world; t=w.node_tree; t.nodes.clear(); out=nd(t,'OutputWorld'); bg=nd(t,'Background'); e=nd(t,'TexEnvironment'); e.image=bpy.data.images.load(TEX+'Tycho Star Map/Tycho Star Map.jpg'); c=nd(t,'TexCoord'); mp=nd(t,'Mapping'); mp.inputs['Rotation'].default_value=(0,0,math.radians(rot)); g=nd(t,'Gamma'); g.inputs[1].default_value=1.7
    t.links.new(c.outputs['Generated'],mp.inputs[0]); t.links.new(mp.outputs[0],e.inputs[0]); t.links.new(e.outputs[0],g.inputs[0]); t.links.new(g.outputs[0],bg.inputs[0]); lp=nd(t,'LightPath'); m=nd(t,'Math',operation='MULTIPLY'); m.inputs[1].default_value=strength; t.links.new(lp.outputs['Is Camera Ray'],m.inputs[0]); t.links.new(m.outputs[0],bg.inputs[1]); t.links.new(bg.outputs[0],out.inputs[0])
def earthshine(k=1.0,top=-.02,low=-.42):
    """in low orbit the Earth fills most of the lower sky: give mirror surfaces that reflection (glossy rays only, camera still sees stars)"""
    t=bpy.context.scene.world.node_tree; out=[n for n in t.nodes if n.type=='OUTPUT_WORLD'][0]; old=out.inputs[0].links[0].from_socket; c=nd(t,'TexCoord'); z=nd(t,'SeparateXYZ'); t.links.new(c.outputs['Generated'],z.inputs[0]); mr=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); mr.inputs[1].default_value=top; mr.inputs[2].default_value=low; t.links.new(z.outputs['Z'],mr.inputs[0])
    no=nd(t,'TexNoise'); no.inputs['Scale'].default_value=3.2; no.inputs['Detail'].default_value=7; t.links.new(c.outputs['Generated'],no.inputs['Vector']); r=nd(t,'ValToRGB'); e=r.color_ramp.elements; e[0].position=.42; e[0].color=(.05,.17,.42,1); e[1].position=.60; e[1].color=(.86,.91,.97,1); t.links.new(no.outputs['Fac'],r.inputs['Fac'])
    b=nd(t,'Background'); t.links.new(r.outputs['Color'],b.inputs[0]); lp=nd(t,'LightPath'); m1=nd(t,'Math',operation='MULTIPLY'); m2=nd(t,'Math',operation='MULTIPLY'); m2.inputs[1].default_value=k; t.links.new(lp.outputs['Is Glossy Ray'],m1.inputs[0]); t.links.new(mr.outputs[0],m1.inputs[1]); t.links.new(m1.outputs[0],m2.inputs[0]); t.links.new(m2.outputs[0],b.inputs[1]); ad=nd(t,'AddShader'); t.links.new(old,ad.inputs[0]); t.links.new(b.outputs[0],ad.inputs[1]); t.links.new(ad.outputs[0],out.inputs[0])
RS=np.random.RandomState
def fbm(x,y,seed=0,oct=6,scale=1.,gain=.5,puffy=False):
    r=RS(seed); h=np.zeros_like(x,float); a=1
    P=r.permutation(512); G=r.uniform(0,2*np.pi,512)
    def n2(x,y):
        i=np.floor(x).astype(int); j=np.floor(y).astype(int); u=x-i; v=y-j; f=lambda t:t*t*t*(t*(t*6-15)+10)
        def g(a,b,du,dv): q=G[P[(P[a&511]+b)&511]]; return np.cos(q)*du+np.sin(q)*dv
        U,V=f(u),f(v); return ((g(i,j,u,v)*(1-U)+g(i+1,j,u-1,v)*U)*(1-V)+(g(i,j+1,u,v-1)*(1-U)+g(i+1,j+1,u-1,v-1)*U)*V)*1.5
    for k in range(oct): q=n2(x*scale*2**k+17.3*k,y*scale*2**k-9.1*k); h+=a*((abs(q)*2.2-.45) if puffy==2 else (1-abs(q)*2) if puffy else q); a*=gain
    return h
def terrain(size,n,fn,m,cx=0,cy=0,name='ter'):
    X,Y=np.meshgrid(np.linspace(-size/2,size/2,n)+cx,np.linspace(-size/2,size/2,n)+cy); Z=fn(X,Y); me=bpy.data.meshes.new(name); V=np.stack([X,Y,Z],-1).reshape(-1,3)
    i=np.arange(n*n).reshape(n,n); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
    me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4)); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.update(calc_edges=True)
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m); return o
def cloudsea(z=-30,size=900,n=420,col=(.95,.95,.97),seed=3,amp=16,scale=.012,cy=0):
    """billowing cumulus deck: rounded tops, soft shaded valleys"""
    m=mat('cl',col,1); b=m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(.80,.86,1,1); b.inputs['Emission Strength'].default_value=.20; b.inputs['Subsurface Weight'].default_value=0
    def f(X,Y):
        w=fbm(X,Y,seed+20,3,scale*.45); big=fbm(X+22*w,Y-18*w,seed,2,scale*.55); h=fbm(X+9*w,Y+9*w,seed+1,6,scale*1.25,.47,2); return z+amp*(1.15*big+.95*h)
    return terrain(size,n,f,m,cy=cy)
def puff(loc,size,col=(.8,.8,.8),dens=.8,seed=0,scale=2.4,emit=0,cam=None,soft=1.0):
    """camera-facing smoke/cloud billboard with fractal alpha"""
    m=bpy.data.materials.new('puff'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); out=nd(t,'OutputMaterial'); tr=nd(t,'BsdfTransparent'); df=nd(t,'BsdfDiffuse'); df.inputs[0].default_value=(*col,1); em=nd(t,'Emission'); em.inputs[0].default_value=(*col,1); em.inputs[1].default_value=emit; ad=nd(t,'AddShader'); t.links.new(df.outputs[0],ad.inputs[0]); t.links.new(em.outputs[0],ad.inputs[1])
    c=nd(t,'TexCoord'); mp=nd(t,'Mapping'); mp.inputs['Location'].default_value=(seed*3.7,seed*1.9,seed*.7); n=nd(t,'TexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=7; n.inputs['Roughness'].default_value=.62; t.links.new(c.outputs['Object'],mp.inputs[0]); t.links.new(mp.outputs[0],n.inputs['Vector'])
    ln=nd(t,'VectorMath',operation='LENGTH'); t.links.new(c.outputs['Object'],ln.inputs[0]); r=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); r.inputs[1].default_value=.5; r.inputs[2].default_value=.05; t.links.new(ln.outputs['Value'],r.inputs[0])
    nr=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); nr.inputs[1].default_value=.38; nr.inputs[2].default_value=.68; t.links.new(n.outputs['Fac'],nr.inputs[0]); mu=nd(t,'Math',operation='MULTIPLY'); t.links.new(r.outputs[0],mu.inputs[0]); t.links.new(nr.outputs[0],mu.inputs[1]); d=nd(t,'Math',operation='MULTIPLY',use_clamp=True); d.inputs[1].default_value=dens*1.6; t.links.new(mu.outputs[0],d.inputs[0])
    mx=nd(t,'MixShader'); t.links.new(d.outputs[0],mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(ad.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],out.inputs[0])
    o=mesh_obj('puff',[(-.5,0,-.5),(.5,0,-.5),(.5,0,.5),(-.5,0,.5)],[(0,1,2,3)],m,False); o.location=loc; o.scale=(size if np.isscalar(size) else size[0],1,size if np.isscalar(size) else size[1]); o.visible_shadow=False
    o['bill']=1; o['map']=1; return o
def backdrop(path,dist=420,width=560,z=0,gain=1.0,x=0,crop=None,flip=False):
    """real photograph as a distant, self-lit backdrop"""
    from PIL import Image; im=Image.open(path).convert('RGB')
    if crop: W,H_=im.size; im=im.crop((int(crop[0]*W),int(crop[1]*H_),int(crop[2]*W),int(crop[3]*H_))); path=f'work/bd_{os.path.basename(path)[:-4]}_{int(crop[1]*100)}.png'; im.save(path)
    h=width*im.height/im.width; m=bpy.data.materials.new('bd'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); out=nd(t,'OutputMaterial'); em=nd(t,'Emission'); i=nd(t,'TexImage'); i.image=bpy.data.images.load(os.path.abspath(path)); t.links.new(i.outputs[0],em.inputs[0]); em.inputs[1].default_value=gain; t.links.new(em.outputs[0],out.inputs[0])
    o=mesh_obj('bd',[(-width/2,0,-h/2),(width/2,0,-h/2),(width/2,0,h/2),(-width/2,0,h/2)],[(0,1,2,3)],m,False); uv=o.data.uv_layers.new(); a,b=(1,0) if flip else (0,1)
    for k,c in enumerate(((a,0),(b,0),(b,1),(a,1))): uv.data[k].uv=c
    o.location=(x,dist,z); o.visible_shadow=False; o.visible_diffuse=False; o.visible_glossy=True; return o
def face(cam):
    for o in bpy.data.objects:
        if o.get('bill'): d=cam.location-o.location; o.rotation_euler=(0,0,math.atan2(d.y,d.x)-math.pi/2 if True else 0)
def imgmat(path,rough=.6,emit=0,name='img',bump=None):
    m=mat(name,rough=rough); t=m.node_tree; b=t.nodes['Principled BSDF']; i=nd(t,'TexImage'); i.image=bpy.data.images.load(os.path.abspath(path)); t.links.new(i.outputs[0],b.inputs['Base Color'])
    if emit: t.links.new(i.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=emit
    return m,i
def uvsphere(r,m,seg=128,ring_=64):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=ring_,radius=r); o=bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def atmosphere(r,col=(.25,.5,1),strength=1.5,power=4.5):
    m=bpy.data.materials.new('atm'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); out=nd(t,'OutputMaterial'); tr=nd(t,'BsdfTransparent'); em=nd(t,'Emission'); em.inputs[0].default_value=(*col,1); lw=nd(t,'LayerWeight'); lw.inputs[0].default_value=.5; f=nd(t,'Math',operation='POWER'); f.inputs[1].default_value=power; t.links.new(lw.outputs['Facing'],f.inputs[0]); g=nd(t,'Math',operation='MULTIPLY'); g.inputs[1].default_value=strength; t.links.new(f.outputs[0],g.inputs[0]); t.links.new(g.outputs[0],em.inputs[1]); a=nd(t,'AddShader'); t.links.new(tr.outputs[0],a.inputs[0]); t.links.new(em.outputs[0],a.inputs[1]); t.links.new(a.outputs[0],out.inputs[0]); o=uvsphere(r,m); o.visible_shadow=False; return o
def earth(r=1,clouds=True,rough=.55):
    """NASA Blue Marble land/ocean + fractal cloud deck"""
    m,i=imgmat('media/bluemarble.jpg' if os.path.exists('media/bluemarble.jpg') else TEX+'Earth (A)/Earth (A).jpg',rough); o=uvsphere(r,m,192,96)
    a=atmosphere(r*1.025,(.22,.48,1),1.1,5); a.parent=o; return o
ease=lambda t:t*t*(3-2*t)
def lerp(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b)) if isinstance(a,(tuple,list)) else a+(b-a)*t
LOOP=dict(d=7.1,shift=-.155)                                              # portrait: distance and picture shift shared by the opening cell and the closing Earth
# portrait framing per scene: lens factor, vertical picture shift (negative = subject higher), horizontal shift. The lower third of a phone screen belongs to the app's own buttons and text.
PORTRAIT=dict(cell=(1,LOOP['shift']),crowd=(1,LOOP['shift']),guang=(1,-.15),buddha=(1,-.13),washington=(1,-.12),lincoln=(1,-.15),telegraph=(1,-.15),columbia=(1,-.15),mammoth=(1,-.14),trike=(1.05,-.13),asteroid=(1,-.10),bulb=(1.24,-.15),
 sapiens=(1.55,-.14),sapiens2=(1,-.10),fire=(1,-.14),haulers=(1,-.10),phalanx=(1,-.10),trench=(1.03,-.11),mark1=(1.62,-.13),dogfight=(1,-.09),britain=(1.4,-.10),zeros=(1.38,-.10),t34=(1.26,-.13),b29=(1.5,-.12),x1=(1.02,-.13),hueys=(1.35,-.09),flyer=(1.16,-.13),
 globe=(.94,-.14),dna=(1,0),everest=(1.05,-.10),summit=(1.05,-.12),sputnik=(1,-.13),saturn=(1.12,-.10),eagle=(1,-.10),discovery=(1,-.13),iss=(1,-.12),ingenuity=(1,-.08),webb=(.86,-.12),mind=(1,-.2265))
def run(argv):
    """scenes.py NAME WxH a-b step out spp-scale threads"""
    name=argv[0]; w,h=[int(x) for x in argv[1].split('x')]; f,N,spp=SC[name]; a,b=(0,N-1) if argv[2]=='all' else [int(x) for x in argv[2].split('-')]; step=int(argv[3]); out=argv[4]; k=float(argv[5]) if len(argv)>5 else 1; th=int(argv[6]) if len(argv)>6 else 0
    s=reset(w,h,max(2,int(spp*k)),4,threads=th); PF=os.environ.get('NOPUFF'); os.makedirs(out,exist_ok=True); asp=w/h; FLAGS['asp']=asp; np.random.seed(5); random.seed(5); r=f(asp); upd,track=r if isinstance(r,tuple) else (r,[]); cam=s.camera
    if asp<1: k_,sy=PORTRAIT[name]; cam.data.lens*=k_; cam.data.shift_y=sy
    s.render.use_motion_blur=True; s.render.motion_blur_shutter=MB[name]; s.frame_start=-5; s.frame_end=N+5; T0=time.time()
    s.cycles.denoising_quality=os.environ.get('DQ') or ('FAST' if k<.55 else 'HIGH')
    if os.environ.get('DP'): s.cycles.denoising_prefilter=os.environ['DP']
    for i in sorted(set(range(a,b+1,step))|({b} if step>1 else set())):
        p=f'{out}/{name}_{i:03d}.png'
        if os.path.exists(p): continue
        O=[cam]+list(track)
        for o in O: o.animation_data_clear()
        for j in (i-1,i+1,i):
            FLAGS['light']=(j!=i); upd(j/(N-1),j); face(cam) if j==i else None
            for o in O: o.keyframe_insert('location',frame=j); o.keyframe_insert('rotation_euler',frame=j); 
        s.frame_set(i); shoot(p)
    print('DONE',name,N,round((time.time()-T0)/max(1,len(range(a,b+1,step))),2),'s/frame',flush=True)
