import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from world import *
G=Garment
def skins(): return dict(af=noise_mat('af',(.075,.038,.023),(.12,.065,.04),14,.5,0,.05),eg=noise_mat('eg',(.20,.10,.055),(.28,.15,.085),14,.5,0,.05),gr=noise_mat('gr',(.33,.18,.11),(.43,.25,.16),14,.5,0,.05))
def hair(): return mat('hair',(.012,.009,.008),.65)
@scene('cell',48,20)
def _(asp):
    w=bpy.context.scene.world.node_tree; sky((0,.2,1),(.004,.03,.045),(.012,.09,.12),suncol=(.05,.35,.4),disc=2,glow=3,gstr=.5,power=.7)
    n=96; U,W_=np.meshgrid(np.linspace(0,2*np.pi,2*n,endpoint=False),np.linspace(0,np.pi,n)); F=[(j*2*n+i,j*2*n+(i+1)%(2*n),(j+1)*2*n+(i+1)%(2*n),(j+1)*2*n+i) for j in range(n-1) for i in range(2*n)]
    def cass(e):  # Cassini oval of revolution: circle (e=0) -> two daughter cells (e->1), constant volume-ish
        th=W_; a=e; c2=np.cos(2*th); r=np.sqrt(np.maximum(1e-6,a*a*c2+np.sqrt(np.maximum(0,1-a**4*np.sin(2*th)**2)))); return r
    nz=fbm(np.cos(U)*np.sin(W_)*2+5,np.sin(U)*np.sin(W_)*2+W_,4,5,1.3)
    def shape(e): r=cass(e)*(1+.012*nz); return np.stack([r*np.cos(W_),r*np.sin(W_)*np.cos(U),r*np.sin(W_)*np.sin(U)],-1).reshape(-1,3)
    m=bpy.data.materials.new('mem'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); out=nd(t,'OutputMaterial'); tr=nd(t,'BsdfTransparent'); tr.inputs[0].default_value=(.72,.95,.9,1); em=nd(t,'Emission'); em.inputs[0].default_value=(.16,.85,.62,1); lw=nd(t,'LayerWeight'); lw.inputs[0].default_value=.42; p=nd(t,'Math',operation='POWER'); p.inputs[1].default_value=2.6; t.links.new(lw.outputs['Facing'],p.inputs[0])
    no=nd(t,'TexNoise'); no.inputs['Scale'].default_value=9; no.inputs['Detail'].default_value=8; c=nd(t,'TexCoord'); t.links.new(c.outputs['Object'],no.inputs['Vector']); mr=nd(t,'MapRange'); mr.inputs[1].default_value=.35; mr.inputs[2].default_value=.75; mr.inputs[3].default_value=.25; mr.inputs[4].default_value=1.7; t.links.new(no.outputs['Fac'],mr.inputs[0]); mu=nd(t,'Math',operation='MULTIPLY'); t.links.new(p.outputs[0],mu.inputs[0]); t.links.new(mr.outputs[0],mu.inputs[1]); s2=nd(t,'Math',operation='MULTIPLY_ADD'); s2.inputs[1].default_value=1.7; s2.inputs[2].default_value=.05; t.links.new(mu.outputs[0],s2.inputs[0]); t.links.new(s2.outputs[0],em.inputs[1]); ad=nd(t,'AddShader'); t.links.new(tr.outputs[0],ad.inputs[0]); t.links.new(em.outputs[0],ad.inputs[1]); gl=nd(t,'BsdfGlossy'); gl.inputs['Roughness'].default_value=.25; mx=nd(t,'MixShader'); mx.inputs[0].default_value=.07; t.links.new(ad.outputs[0],mx.inputs[1]); t.links.new(gl.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],out.inputs[0])
    o=mesh_obj('cell',shape(0),F,m)
    dna=mat('dna',(.9,.55,.15),.4,emit=(1,.5,.12),estr=1.1); rib=mat('rib',(.2,.7,.6),.5,emit=(.2,.8,.6),estr=.35); r=RS(2)
    K=[]; q=np.zeros(3); v=r.normal(size=3)
    for k in range(420): v=.86*v+.5*r.normal(size=3)-.35*q; q=q+v*.035; K.append(q.copy())
    K=np.array(K); K-=K.mean(0); K*=.42/np.abs(K).max(); cu=bpy.data.curves.new('d','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0085; sp=cu.splines.new('NURBS'); sp.points.add(len(K)-1); sp.points.foreach_set('co',np.c_[K,np.ones(len(K))].ravel()); sp.use_cyclic_u=True; cu.materials.append(dna); D=[bpy.data.objects.new('dna',cu),bpy.data.objects.new('dna2',cu)]; [bpy.context.collection.objects.link(d) for d in D]
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.02); proto=bpy.context.object; proto.data.materials.append(rib); proto.location=(0,0,-90); R=[]
    for k in range(330):
        d=r.normal(size=3); d/=np.linalg.norm(d); x=bpy.data.objects.new('r',proto.data); bpy.context.collection.objects.link(x); R.append((x,d*r.uniform(.45,.9)))
    sn=mat('snow',(.5,.7,.7),.9,emit=(.3,.6,.6),estr=.25)
    for k in range(220):
        x=bpy.data.objects.new('s',proto.data.copy()); x.data.materials.clear(); x.data.materials.append(sn); bpy.context.collection.objects.link(x); x.location=r.uniform((-9,-4,-5),(9,10,5)); x.scale=(r.uniform(.15,.75),)*3
        if x.location.y<0 and abs(x.location.x)<1.6 and abs(x.location.z)<1.6: x.location.y+=8
    PIV=None
    if asp<1:       # portrait: the cell divides from top to bottom
        PIV=bpy.data.objects.new('piv',None); bpy.context.collection.objects.link(PIV); [setattr(q_,'parent',PIV) for q_ in [o]+D+[x for x,_p in R]]
    area((0,2,5),300,5,(.5,.95,1)); cam=camera(50); cam.data.dof.use_dof=True; cam.data.dof.focus_distance=6.1; cam.data.dof.aperture_fstop=.55
    def u(t,i):
        e=.985*ease(min(1,max(0,(i-16)/31))) ; v=shape(e); o.data.vertices.foreach_set('co',v.ravel()); o.data.update(); a=.25*t; o.rotation_euler=(a,0,.18*t)
        off=.98*e if e>.35 else 0; off=ease(min(1,max(0,(e-.25)/.7)))*.93
        for k,d in enumerate(D): d.location=((-1)**k*off*.86,0,0); d.rotation_euler=(a+t*.6,t*.8*(1 if k else -1),0); s=1-.42*ease(e); d.scale=(s*(1+.35*e*(1-off)),s,s)
        k=off/.93
        for x,p0 in R: g=np.sign(p0[0]) or 1; x.location=(lerp(p0[0],g*.80+(p0[0]-g*.4)*.62,k),p0[1]*(1-.47*k),p0[2]*(1-.47*k))
        if PIV: PIV.rotation_euler=(0,math.radians(lerp(92,74,t)),0); cam.data.dof.focus_distance=LOOP['d']-.1
        look(cam,(0,-6.2 if asp>1 else -LOOP['d'],0),(0,0,0)); 
    return u,[]
def hero(path,rot,size,cams,pv=1.25,pcams=None,lens=50,key=(1,.9,.76),rim=(.5,.68,1),kE=420,rE=700,dz=0,bg=None,rough=None,floor=None,fE=60):
    p,o=load(path,size,rot=rot); area((3.2,-3.4,3.6),kE,1.6,key); area((-3.6,2.6,1.8),rE,1.4,rim); area((3.4,3.2,.6),rE*.55,1.1,rim); area((0,-5,-1.5),fE,5)
    if floor is not None:
        g=mat('fl',(.012,.012,.014),.32); bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,floor)); bpy.context.object.data.materials.append(g)
    if floor is not None and FLAGS.get('asp',2)<1:                       # portrait shows more floor: keep the studio lights out of its reflection
        for l_ in bpy.data.objects:
            if l_.type=='LIGHT': l_.visible_glossy=False
    cam=camera(lens)
    def u(t,i):
        a,b=cams if u.asp>1 or not pcams else pcams; q=lerp(a,b,t); r=math.radians(q[0]); el=math.radians(q[1]); d=q[2]*(1 if u.asp>1 else u.v); tz=q[3] if len(q)>3 else 0; look(cam,(d*math.sin(r)*math.cos(el),-d*math.cos(r)*math.cos(el),tz+d*math.sin(el)),(q[4] if len(q)>4 else 0,0,tz),q[5] if len(q)>5 else 0)
    u.asp=2; u.v=1.0 if pcams else pv; return u
def H(name,frames,path,rot,size,cams,**kw):
    @scene(name,frames,14)
    def f(asp): u=hero(path,rot,size,cams,**kw); u.asp=asp; return u,[]
H('guang',24,SI+'guang_full.glb',None,2.2,((40,4,4.3,.02),(4,10,3.5,.05)),pv=1.68)
H('buddha',24,SI+'buddha_full.glb',None,2.2,((30,-6,6.0,.0),(4,3,4.6,.06)),lens=45,pv=.92)
H('washington',12,SI+'washington_full.glb',None,3.2,((38,-12,4.0,.35),(26,-8,3.3,.55)),lens=45,pv=1.42)
H('lincoln',24,SI+'lincoln1_full.glb',None,2.2,((38,0,3.9),(24,2,3.3)),lens=60,pv=1.60)
H('telegraph',12,SI+'telegraph_full.glb',None,2.6,((30,20,3.9),(12,14,3.1)),lens=45,kE=700,pcams=((-64,26,4.5,-.05),(-50,20,4.25,-.05)))
H('columbia',24,SI+'columbia_full.glb',None,2.4,((-20,6,4.6),(18,2,3.7)))
H('mammoth',18,SI+'mammoth_full.glb',None,3.2,((38,-4,5.0,.05),(24,-7,4.0,.12)),lens=38,pv=1.22,floor=-1.12,kE=520,rE=900)
@scene('trike',48,14)
def _(asp):
    p,o=load(SI+'trike_full.glb',4.4); lo,hi=bbox(o); g=noise_mat('gr',(.018,.013,.01),(.05,.035,.025),1.2,.95,0,.7); terrain(60,160,lambda X,Y:lo.z-.02+.10*fbm(X,Y,3,5,.35),g); sky((.2,1,.1),(.16,.055,.02),(.006,.006,.012),disc=2,glow=12,gstr=.55,suncol=(1,.42,.12),power=.4)
    area((3,-3.5,3),320,1.6,(1,.78,.5)); area((-3.4,3,2.4),1300,1.5,(1,.5,.2)); area((3.5,3.5,1.5),700,1.4,(1,.55,.25)); 
    for k in range(9): puff(((k-4)*2.4,3.5+k%3*1.5,lo.z+.7),(5,2.2),(.35,.16,.07),.32,k,1.8,.12)
    cam=camera(32 if asp>1 else 24)
    def u(t,i): a=math.radians(lerp(-38,-4,ease(t))); d=lerp(4.4,3.1,ease(t))*(1 if asp>1 else 1.2); look(cam,(d*math.sin(a),-d*math.cos(a),lerp(-.35,.12,t)),(0,-.5,lerp(.0,.1,t)),lerp(-3,2,t))
    return u,[]
@scene('asteroid',24,14)
def _(asp):
    stars(1.6,40); p,o=load(NASA+'3D Models/1999 RQ36 asteroid/1999 RQ36 asteroid.glb',2); m=noise_mat('rock',(.075,.066,.058),(.21,.185,.16),5,.95,0,1.0,10)
    t=m.node_tree; tc=[n for n in t.nodes if n.type=='TEX_COORD'][0]; nz=[n for n in t.nodes if n.type=='TEX_NOISE'][0]; t.links.new(tc.outputs['Generated'],nz.inputs['Vector']); [setattr(n.inputs['Distance'],'default_value',.05) for n in t.nodes if n.type=='BUMP']
    for q in o:
        if q.type=='MESH': q.data.materials.clear(); q.data.materials.append(m); q.data.polygons.foreach_set('material_index',[0]*len(q.data.polygons))
    for q in [q for q in o if q.type=='MESH']:   # source file carries inverted custom normals: rebuild clean ones
        import bmesh; old=q.data; me=bpy.data.meshes.new('ast'); me.from_pydata([v.co[:] for v in old.vertices],[],[p_.vertices[:] for p_ in old.polygons]); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.materials.append(m); q.data=me
    # Earth 66 million years ago: deliberately cloud-covered limb, no modern coastlines
    e=noise_mat('oce',(.012,.05,.12),(.55,.6,.65),2.2,.5,0,0,10); r=[n for n in e.node_tree.nodes if n.type=='VALTORGB'][0]; r.color_ramp.elements[0].position=.46; r.color_ramp.elements[1].position=.62; E_=uvsphere(30,e,256,128); [n for n in e.node_tree.nodes if n.type=='TEX_NOISE'][0].inputs['Scale'].default_value=.22; E_.location=(14,64,-24); A=atmosphere(30.7,(.25,.5,1),1.5,4); A.location=E_.location
    sun((-.75,.42,-.28),5.5,.5,(1,.93,.84)); area((5,3,-2),60,3,(.3,.5,1)); area((2.5,-5,2.5),420,1.2,(1,.93,.84)); cam=camera(35)
    def u(t,i): p.location=(lerp(-1.5,.9,t),lerp(-1.2,7,t*t),lerp(.75,-.25,t)); p.rotation_euler=(1.2*t,.5+1.7*t,.4*t); look(cam,(0,-6,.1),(lerp(-.4,1.0,t),6,-.3),lerp(4,-5,t))
    return u,[p]
@scene('bulb',12,20)
def _(asp):
    """Edison's December 1879 demonstration lamp: glass globe, horseshoe of carbonised Bristol board, platinum screw clamps. It lights on the beat."""
    from people import lathe
    def thin(name,col,ior,k):   # thin-walled glass: mostly see-through, bright at grazing angles (no noisy refraction)
        m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=nd(t,'OutputMaterial'); tr=nd(t,'BsdfTransparent'); tr.inputs[0].default_value=(*col,1); g=nd(t,'BsdfAnisotropic') if hasattr(bpy.types,'ShaderNodeBsdfAnisotropic') else nd(t,'BsdfGlossy'); g.inputs['Roughness'].default_value=.05; f=nd(t,'LayerWeight'); f.inputs[0].default_value=ior; mu=nd(t,'Math',operation='MULTIPLY'); mu.inputs[1].default_value=k; t.links.new(f.outputs['Facing'],mu.inputs[0]); mx=nd(t,'MixShader'); t.links.new(mu.outputs[0],mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(g.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],o.inputs[0]); return m
    gl=thin('glass',(.97,.98,.96),.42,.75); lathe('globe',[(0,1.30),(.018,1.27),(.03,1.20),(.14,1.165),(.30,1.07),(.42,.90),(.475,.68),(.46,.45),(.38,.22),(.27,.02),(.19,-.16),(.155,-.36),(.15,-.62)],gl,96)
    lathe('stem',[(.075,-.62),(.072,-.10),(.060,.02),(.045,.07),(.018,.085),(0,.088)],thin('stem',(.93,.95,.93),.45,.8),48); wood=noise_mat('walnut',(.055,.026,.012),(.11,.055,.026),5,.38,0,.12); br=mat('brass',(.62,.42,.16),.28,1); pt=mat('platinum',(.72,.71,.69),.25,1)
    lathe('collar',[(0,-.60),(.175,-.60),(.19,-.63),(.19,-.70),(.175,-.73),(0,-.73)],br,64); lathe('base',[(0,-.73),(.26,-.73),(.29,-.77),(.29,-.98),(.34,-1.02),(.34,-1.12),(0,-1.12)],wood,64)
    for s_ in(1,-1): cyl((s_*.045,-.02,.05),(s_*.105,0,.20),.007,pt,10); box((s_*.108,0,.225),(.030,.034,.060),pt,bevel=.005); cyl((s_*.108,-.026,.232),(s_*.108,-.014,.232),.011,pt,14); lathe('post',[(0,.10),(.03,.10),(.034,.07),(.034,0),(0,0)],br,24).location=(s_*.235,-.17,-.90)
    em=mat('filament',(.02,.012,.008),.8,emit=(1,.40,.09),estr=0); E_=em.node_tree.nodes['Principled BSDF'].inputs; n=44; V=[];F=[]
    for i in range(n+1):       # horseshoe: legs bow outward, round crown
        q=i/n; a=math.pi*(1.0-q)*1.0; u_=abs(2*q-1); x=.235*math.cos(a)*(1.0-.46*max(0,(u_-.52)/.48)**1.6) if u_>.52 else .235*math.cos(a); z=.60+.20*math.sin(a)-.36*max(0,(u_-.30)/.70)**1.35; V+=[(x,-.008,z-.0),(x,.008,z-.0),(x*.925,.008,z-.016*math.sin(a)),(x*.925,-.008,z-.016*math.sin(a))]
    for i in range(n): F+=[(4*i+j,4*i+(j+1)%4,4*i+4+(j+1)%4,4*i+4+j) for j in range(4)]
    mesh_obj('horseshoe',V,F,em); tb=mat('table',(.035,.020,.012),.42); bpy.ops.mesh.primitive_plane_add(size=16,location=(0,2,-1.12)); bpy.context.object.data.materials.append(noise_mat('bench',(.030,.016,.009),(.060,.034,.019),2.2,.40,0,.15)); bpy.ops.mesh.primitive_plane_add(size=16,location=(0,3.4,2),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(noise_mat('wall',(.050,.036,.026),(.075,.055,.040),.9,.95,0,.2))
    L=bpy.data.objects.new('L',bpy.data.lights.new('L','POINT')); bpy.context.collection.objects.link(L); L.data.color=(1,.52,.20); L.data.shadow_soft_size=.10; L.location=(0,0,.62); L.visible_glossy=False; area((-3.2,-2.4,2.6),150,1.1,(.55,.70,1)); area((3.0,-1.6,1.6),70,.7,(.60,.74,1)); cam=camera(41 if asp>1 else 30)
    def u(t,i):
        g=[.02,.14,.55,1.12,1.18,1.06,1.0,.99,1.0,1.01,1.0,1.0][min(i,11)]; E_['Emission Strength'].default_value=26*g; E_['Emission Color'].default_value=(1,lerp(.16,.52,min(1,g)),lerp(.02,.17,min(1,g)),1); L.data.energy=560*g**1.3; a=math.radians(lerp(-17,-5,t)); d=lerp(5.3,4.5,t); look(cam,(d*math.sin(a),-d*math.cos(a),lerp(.45,.62,t)),(0,0,.14),0)
    return u,[]
if __name__=='__main__': run(sys.argv[1:])
