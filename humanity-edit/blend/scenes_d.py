import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from world import *; from scenes_a import skins,hair
from scenes_c import khaki_man
G=Garment
def ll(lon,lat,r=1): a,b=math.radians(lon),math.radians(lat); return Vector((r*math.cos(b)*math.cos(a),r*math.cos(b)*math.sin(a),r*math.sin(b)))
ROUTE=[(-6.35,36.78),(-16.4,27.8),(-21,13),(-27,-1),(-34.0,-8.6),(-41.5,-23.6),(-55.5,-35.6),(-66.8,-49.4),(-67.8,-52.6),(-71,-53.6),(-75.5,-52.4),(-76.5,-38),(-100,-24),(-138.8,-14.8),(-165,-2),(170,9),(145.0,13.0),(126.0,10.7),(123.9,9.6),(118.5,7.6),(114.6,5.6),(119.6,6.0),(125.5,3.2),(127.0,.6),(126.6,-4.0),(124.6,-10.0),(110,-18),(78,-36.5),(45,-39.5),(18.6,-36.0),(4,-20),(-13,-1),(-19.5,11),(-24.0,15.0),(-27,28),(-14,36.3),(-6.6,36.7)]
@scene('globe',24,14,.12)
def _(asp):
    stars(1.0,10); m,_i=imgmat('media/bluemarble.jpg',.5); e=uvsphere(1,m,256,128); a=atmosphere(1.028,(.25,.52,1),1.0,5)
    P=[]
    for (a0,b0),(a1,b1) in zip(ROUTE,ROUTE[1:]):
        p,q=ll(a0,b0),ll(a1,b1); w=p.angle(q); n=max(2,int(w/.02))
        for k in range(n): t=k/n; P.append(((p*math.sin((1-t)*w)+q*math.sin(t*w))/math.sin(w)).normalized()*1.008)
    P.append(ll(*ROUTE[-1],1.008)); cu=bpy.data.curves.new('r','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0062; cu.bevel_resolution=3; s=cu.splines.new('POLY'); s.points.add(len(P)-1); s.points.foreach_set('co',[c for p in P for c in(*p,1)]); cu.materials.append(mat('line',(1,.42,.05),.4,emit=(1,.40,.05),estr=5)); L=bpy.data.objects.new('r',cu); bpy.context.collection.objects.link(L)
    hd=uvsphere(.02,mat('hd',(1,.8,.5),.4,emit=(1,.75,.4),estr=9),24,12); u0=[math.atan2(p.y,p.x) for p in P]; S_=sun((-.5,.75,-.32),4.6,.6,(1,.96,.9)); area((-3,-3,1.5),30,2,(.5,.65,1)); cam=camera(50 if asp>1 else 30)
    R=bpy.data.objects.new('g',None); bpy.context.collection.objects.link(R); [setattr(o,'parent',R) for o in(e,a,L,hd)]
    lon=np.unwrap(u0)
    def u(t,i):
        f=min(1,max(.02,.02+.98*ease(t)**.92)); k=f*(len(P)-1); j=min(len(P)-2,int(k)); cu.bevel_factor_end=f; hd.location=P[j].lerp(P[j+1],k-j); w=math.radians(lerp(-62,-318,ease(t)*.5+t*.5)); R.rotation_euler=(0,0,-math.pi/2-w); look(cam,(0,-3.55,lerp(-.35,.15,t)),(0,0,lerp(-.12,.02,t)),-11)
    return u,[R]
@scene('dna',36,16)
def _(asp):
    sky((0,1,.2),(.010,.014,.035),(.004,.005,.014),suncol=(.2,.3,.9),disc=2,glow=5,gstr=.22); N=64; rise=.34; R=1.0; tw=2*math.pi/10.5; gr=math.radians(143); root=bpy.data.objects.new('dna',None); bpy.context.collection.objects.link(root)   # right-handed B-DNA: 10.5 bp/turn, 3.4 A rise, 10 A radius, unequal grooves
    bb=[mat('b1',(.10,.32,.85),.28,.3),mat('b2',(.85,.16,.10),.28,.3)]; col=dict(A=mat('A',(.95,.62,.08),.35),T=mat('T',(.10,.72,.62),.35),G=mat('G',(.90,.90,.92),.35),C=mat('C',(.55,.16,.80),.35)); seq='ATGCGTACCTGAGGCTATTCGGATCCATGCAAGTTCGACTGATCCGTAAGCTTGGCATCAGTCA'; pair=dict(A='T',T='A',G='C',C='G'); pt=lambda k,ph:Vector((R*math.cos(k*tw+ph),R*math.sin(k*tw+ph),(k-N/2)*rise)); O=[]
    for s,ph in enumerate((0,gr)):
        cu=bpy.data.curves.new('s','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.115; cu.bevel_resolution=5; sp=cu.splines.new('NURBS'); sp.points.add(N-1); sp.points.foreach_set('co',[c for k in range(N) for c in(*pt(k,ph),1)]); sp.use_endpoint_u=True; cu.resolution_u=6; cu.materials.append(bb[s]); o=bpy.data.objects.new('s',cu); bpy.context.collection.objects.link(o); O.append(o)
        for k in range(N): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=.175,location=pt(k+.5,ph)); o=bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(bb[s]); O.append(o)
    for k,b in enumerate(seq[:N]): p,q=pt(k,0),pt(k,gr); m_=p.lerp(q,.5+(.05 if b in 'AG' else -.05)); O+=[cyl(p,m_,.082,col[b],12),cyl(m_,q,.082,col[pair[b]],12)]
    for o in O: o.parent=root
    root.rotation_mode='XYZ'; area((4,-5,4),900,3,(1,.93,.85)); area((-5,3,2),1300,3,(.4,.6,1)); area((4,4,-4),700,3,(1,.4,.5)); r=RS(3); mm=mat('mote',(.3,.5,.9),.5,emit=(.3,.5,1),estr=.8)
    for q in range(90): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r.uniform(.01,.035),location=(r.uniform(-9,9),r.uniform(1,10),r.uniform(-5,5))); bpy.context.object.data.materials.append(mm)
    cam=camera(40 if asp>1 else 32); cam.data.dof.use_dof=True; cam.data.dof.aperture_fstop=.9; H=bpy.data.objects.new('h',None); bpy.context.collection.objects.link(H); root.parent=H; H.rotation_euler=(0,math.radians(62 if asp>1 else 20),0)
    def u(t,i): root.rotation_euler=(0,0,-2.9*t); d=lerp(9.2,5.6,ease(t)); cam.data.dof.focus_distance=d-.7; look(cam,(lerp(-2.2,.6,t),-d,lerp(-.6,.3,t)),(lerp(-.6,.2,t),0,0),lerp(-6,6,t))
    return u,[root]
def dem():
    from PIL import Image
    A=np.zeros((1280,1280))
    for i in range(5):
        for j in range(5): a=np.asarray(Image.open(f'dem/12_{3035+i}_{1714+j}.png').convert('RGB')).astype(float); A[j*256:(j+1)*256,i*256:(i+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    return A
@scene('everest',36,12)
def _(asp):
    A=dem(); px=156543.034*math.cos(math.radians(27.9881))/4096; j0,i0=(1716.0811942-1714)*256,(3037.0133333-3035)*256; w=A[int(j0)-40:int(j0)+40,int(i0)-40:int(i0)+40]; q=np.unravel_index(w.argmax(),w.shape); jm,im=int(j0)-40+q[0],int(i0)-40+q[1]; print('summit from data',A[jm,im],'m',flush=True)
    k=.01; X=(np.arange(1280)-im)*px*k*.1; Y=-(np.arange(1280)-jm)*px*k*.1; step=2; Z=A[::step,::step]*k*.1; xs,ys=X[::step],Y[::step]; XX,YY=np.meshgrid(xs,ys); n=len(xs)   # 1 unit = 1 km
    rk=mat('mtn',(.5,.5,.5),.85); t=rk.node_tree; b=t.nodes['Principled BSDF']; g=nd(t,'NewGeometry'); s=nd(t,'SeparateXYZ'); t.links.new(g.outputs['Normal'],s.inputs[0]); no=nd(t,'TexNoise'); no.inputs['Scale'].default_value=9; no.inputs['Detail'].default_value=10; no.inputs['Roughness'].default_value=.65; c=nd(t,'TexCoord'); t.links.new(c.outputs['Object'],no.inputs['Vector']); ad=nd(t,'Math',operation='MULTIPLY_ADD'); ad.inputs[1].default_value=.42; t.links.new(no.outputs['Fac'],ad.inputs[0]); t.links.new(s.outputs['Z'],ad.inputs[2]); mr=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); mr.inputs[1].default_value=.86; mr.inputs[2].default_value=.98; t.links.new(ad.outputs[0],mr.inputs[0]); mx=nd(t,'Mix',data_type='RGBA'); mx.inputs[6].default_value=(.040,.034,.032,1); mx.inputs[7].default_value=(.86,.89,.95,1); t.links.new(mr.outputs[0],mx.inputs['Factor']); t.links.new(mx.outputs[2],b.inputs['Base Color']); bu=nd(t,'Bump'); bu.inputs['Strength'].default_value=.9; bu.inputs['Distance'].default_value=.06; t.links.new(no.outputs['Fac'],bu.inputs['Height']); t.links.new(bu.outputs['Normal'],b.inputs['Normal'])
    me=bpy.data.meshes.new('e'); V=np.stack([XX,YY,Z],-1).reshape(-1,3); ix=np.arange(n*n).reshape(n,n); F=np.stack([ix[1:,:-1],ix[1:,1:],ix[:-1,1:],ix[:-1,:-1]],-1).reshape(-1,4); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4)); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.update(calc_edges=True); o=bpy.data.objects.new('e',me); bpy.context.collection.objects.link(o); me.materials.append(rk)
    sd=(-.85,-.15,.20); sky(sd,(.30,.42,.66),(.012,.04,.15),suncol=(1,.80,.6),disc=2,glow=5,gstr=.25,power=.30); sun(-Vector(sd),9.5,.5,(1,.80,.60)); m=mat('cl',(.95,.93,.95),1); terrain(46,420,lambda X,Y:5.55+.22*np.clip(fbm(X,Y,3,6,.35,.52,True)-.15,-.3,None),m); top=Vector((0,0,A[jm,im]*k*.1)); cam=camera(42 if asp>1 else 28)
    def u(t,i): a=math.radians(lerp(228,196,ease(t))); d=lerp(11.5,6.6,ease(t)); look(cam,(d*math.sin(a),d*math.cos(a),lerp(7.6,8.5,ease(t))),(0,0,top.z-lerp(.95,.62,t)),lerp(-3,2,t))
    return u,[]
@scene('summit',24,14)
def _(asp):
    sd=(.8,.75,.30); sky(sd,(.62,.70,.86),(.015,.045,.19),suncol=(1,.94,.84),disc=.9993,glow=30,gstr=.7,dstr=60,power=.45); sun(-Vector(sd),7,.5,(1,.94,.85)); area((-5,-6,3),420,5,(.6,.75,1)); sn=noise_mat('snow',(.80,.84,.92),(.93,.95,.99),2,.75,0,.45,8)
    f=lambda X,Y:np.where(1,.42*X-.055*X*np.abs(X)*.6,0)-1.15*np.abs(Y-.25*np.sin(X*.5))**1.12*np.where(Y>0,.85,.62)+.05*fbm(X,Y,3,5,.8); terrain(60,340,f,sn); far=noise_mat('far',(.10,.12,.18),(.75,.80,.90),.5,.9,0,.3,8); terrain(520,260,lambda X,Y:-34+30*np.clip(1-np.abs(fbm(X,Y,7,6,.022,.5))*2.2,0,None)**1.5,far,cy=260); terrain(560,200,lambda X,Y:-20+4*fbm(X,Y,9,5,.03,.52,True),mat('cl',(.93,.94,.97),1),cy=240)
    k=skins(); W=noise_mat('wind',(.16,.20,.26),(.22,.27,.34),16,.85,0,.3); W2=noise_mat('wind2',(.20,.17,.12),(.28,.24,.17),16,.85,0,.3); AX=dict(LeftArm=(.35,-.80,.48),LeftForeArm=(.05,-.12,.99),RightArm=(-.35,-.80,.48),RightForeArm=(-.05,.30,.95)); P=[]
    for q,(m_,st,cl) in enumerate((('07_01',12,W),('08_01',30,W2))):
        p=Person(m_,k['gr'],[('helper-tights',.50,.90,G.TORSO+G.ARMS,.045,0,cl),('helper-tights',.10,.56,G.TORSO+G.LEGS,.040,0,cl),('helper-skirt',.47,.60,None,.045,.02,cl),('body',-.01,.13,['LeftFoot','RightFoot','LeftToeBase','RightToeBase','LeftLeg','RightLeg'],.035,0,mat('boot',(.09,.06,.035),.8)),('body',.875,1.2,['Head','Neck1','Neck'],.030,0,cl)],start=st,speed=.42,aim=AX,lean=20,race=(0,.5*q,1-.5*q),gender='male',muscle=.6,weight=.45)
        pk=bpy.data.objects.new('pk',None); bpy.context.collection.objects.link(pk)
        for y in(-.075,.075): c=cyl((y,-.24,-.24),(y,-.24,.30),.062,mat('o2',(.55,.60,.62),.35,.6),16); c.parent=pk
        b=box((0,-.17,.02),(.30,.10,.46),mat('fr',(.22,.18,.10),.9),bevel=.02); b.parent=pk; p.attach(pk,'Spine1',T(0,0,.02),True); a=bpy.data.objects.new('axe',None); bpy.context.collection.objects.link(a); s1=cyl((0,0,-.55),(0,0,.33),.014,mat('ash',(.30,.19,.09),.7),8); s2=box((0,.03,.335),(.018,.30,.028),mat('st',(.5,.5,.52),.3,1)); s1.parent=a; s2.parent=a; p.attach(a,'RightHand',T(0,.05,.02,8,0,0),True); P.append(p)
    rp=[cyl((0,0,0),(0,0,1),.012,mat('rope',(.55,.48,.34),.9),6) for _ in range(8)]; fl=mat('fk',(.95,.97,1),1,emit=(.8,.85,1),estr=.25); r=RS(4); FK=[]
    for q in range(150): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r.uniform(.006,.018)); o=bpy.context.object; o.data.materials.append(fl); FK.append((o,r.uniform(-5,6),r.uniform(-4,5),r.uniform(-2,4),r.uniform(3,7)))
    cam=camera(42 if asp>1 else 30); h=lambda x:float(f(np.array([x]),np.array([.25*math.sin(x*.5)]))[0])
    def u(t,i):
        s=i/30; pos=[]
        for p,x0 in zip(P,(.9,-1.5)): p.update(s); x=x0+.55*s; c=p.v[p.bi].mean(0); y=.25*math.sin(x*.5); p.place(x-(c[1]-.0),y,h(x)-.03,-90); pos.append(Vector((x,y,h(x)+.95)))
        for q,o in enumerate(rp): a_,b_=[pos[1].lerp(pos[0],w)-Vector((0,0,.55*math.sin(math.pi*w))) for w in(q/8,(q+1)/8)]; o.location=a_; o.rotation_euler=(b_-a_).to_track_quat('Z','Y').to_euler(); o.scale=(1,1,(b_-a_).length)
        for o,x,y,z,v in FK: o.location=(((x+6-v*s)%11)-5,y,z+.2*math.sin(s*5+x))
        look(cam,(lerp(-1.4,-.5,t),-6.2,lerp(-1.0,-.7,t)),((lerp(-.1,.45,t) if asp>1 else lerp(-.35,.15,t)),0,lerp(.85,1.15,t)),lerp(-3,0,t))
    return u,[]
def orbit_earth(r,loc,rot): m,_i=imgmat('media/bmclouds.jpg' if os.path.exists('media/bmclouds.jpg') else 'media/bluemarble.jpg',.6); e=uvsphere(r,m,320,160); e.location=loc; e.rotation_euler=[math.radians(a) for a in rot]; a=atmosphere(r*1.014,(.28,.55,1),1.25,4.2); a.location=loc; return e
@scene('sputnik',36,16)
def _(asp):
    stars(1.3,70); earthshine(1.15,.22,-.30); orbit_earth(40,(6,46,-36),(20,0,120)); R=bpy.data.objects.new('sp',None); bpy.context.collection.objects.link(R); al=mat('al',(.90,.91,.92),.16,1); s=uvsphere(.29,al,96,64); s.parent=R; rg=lathe('ring',[(.291,-.012),(.306,-.012),(.306,.012),(.291,.012)],mat('al2',(.6,.6,.62),.3,1),64); rg.parent=R; dk=mat('dk',(.12,.12,.13),.4,.9)
    for k in range(36): a=k*math.pi/18; b=cyl((.299*math.cos(a),.299*math.sin(a),-.02),(.299*math.cos(a),.299*math.sin(a),.02),.006,dk,8); b.parent=R
    for k,(a,L) in enumerate(((45,2.4),(225,2.4),(135,2.9),(315,2.9))):   # two antenna pairs, 2.4 m and 2.9 m, 35 deg to the axis
        a=math.radians(a); d=Vector((math.sin(math.radians(35))*math.cos(a),math.sin(math.radians(35))*math.sin(a),-math.cos(math.radians(35)))); n=Vector((math.cos(a)*.92,math.sin(a)*.92,.39)).normalized()*.285; b=cyl(n,n+d*L,.011,al,10,.006); b.parent=R; c=cyl(n*.98,n+d*.16,.026,dk,12,.014); c.parent=R
    sun((-.8,.45,-.35),6.5,.5,(1,.95,.88)); area((-3,-3,1),70,2.5,(.5,.68,1)); area((2.5,-2,2.5),90,1.2,(1,.95,.9)); cam=camera(42 if asp>1 else 30)
    def u(t,i): R.location=(lerp(-.55,.35,t),0,lerp(-.10,.08,t)); R.rotation_euler=(math.radians(62+10*t),math.radians(14),math.radians(-38+70*t)); d=lerp(3.7,2.7,ease(t)); look(cam,(lerp(-.7,.3,t),-d,lerp(.25,.05,t)),(0,0,-.05),lerp(-10,4,t))
    return u,[R]
@scene('saturn',30,14)
def _(asp):
    airs=(.6,-.55,.42); sky(airs,(.20,.36,.66),(.012,.05,.20),suncol=(1,.95,.88),disc=2,glow=6,gstr=.2,power=.6); sun(-Vector(airs),6.5,.5,(1,.96,.90)); area((-14,-16,4),2600,9,(.8,.88,1)); p,o=load(NASA+'3D Models/Saturn V/Saturn V.glb',36)
    # NASA's model has a navy LOX-tank texture; the flown rockets were white there, so use a repainted copy (flags kept)
    wt=bpy.data.images.load(os.path.abspath('media/saturn_t.png')); [setattr(q,'image',wt) for m in bpy.data.materials if m.use_nodes for q in m.node_tree.nodes if q.type=='TEX_IMAGE' and q.image and 'SATURNVT' in q.image.name]
    lo,hi=bbox(o); R=bpy.data.objects.new('sv',None); bpy.context.collection.objects.link(R); p.parent=R; fl=[]
    for k,(sz,dz,c,e) in enumerate(((5.2,-2.2,(1,.56,.14),3.0),(6.4,-5.6,(1,.36,.05),2.0),(8.2,-10.5,(1,.25,.025),1.45),(10.5,-17,(1,.20,.018),1.1),(13.5,-26,(1,.17,.015),.85),(18,-39,(.9,.18,.03),.5))): q=puff((0,0,lo.z+dz),(sz,sz*1.7),c,1.5,k+2,2.2,e); q.parent=R; fl.append(q)
    L=bpy.data.objects.new('L',bpy.data.lights.new('L','POINT')); bpy.context.collection.objects.link(L); L.data.energy=9000; L.data.color=(1,.66,.32); L.data.shadow_soft_size=3; L.parent=R; L.location=(0,-1,lo.z-4); cam=camera(30 if asp>1 else 22)
    def u(t,i):
        j=.07*math.sin(i*2.7); R.location=(j*.4,0,lerp(-9,13,t*t*.55+t*.45)); R.rotation_euler=(math.radians(3),math.radians(lerp(0,3.5,t)),math.radians(20+16*t))
        for k,q in enumerate(fl): q.scale.x*=1; q.location.x=.25*math.sin(i*1.9+k*2)*(k*.5)
        look(cam,(-22,-64,lerp(-32,-28,t)),(j,0,lerp(-18,-3,t)),lerp(-6,3,t)+j*5)
    return u,[R]
@scene('eagle',36,14)
def _(asp):
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1); reg=noise_mat('reg',(.115,.108,.100),(.185,.175,.163),3,.97,0,.8,10); r=RS(11); H=[(r.uniform(-60,60),r.uniform(-4,110),min(3.2,abs(r.normal())**2.2*2+.3)) for _ in range(300)]
    def f(X,Y):
        Z=.10*fbm(X,Y,4,6,.25)+.03*fbm(X,Y,5,4,1.6)
        for x,y,R in H: d=np.hypot(X-x,Y-y)/R; q=d<1.8; Z[q]+=(np.where(d<1,-.20*R*(1-d*d),0)+.045*R*np.exp(-((d-1.05)/.22)**2))[q]
        return Z
    terrain(150,560,f,reg,cy=52); sun((.93,.30,-.19),9.5,.53,(1,.97,.92)); p,o=load('nasa3d/lm.glb',7.0); lo,hi=bbox(o); area((-9,-9,4),500,6,(.75,.82,1)); du=[puff((x,-.5+y,.4),(s,s*.28),(.55,.53,.50),.6,i,1.7,.12) for i,(x,y,s) in enumerate(((-3.2,0,8),(3.2,.4,8),(0,-1.2,7)))]; cam=camera(35 if asp>1 else 26)
    def u(t,i):
        z=lerp(5.2,.35,1-max(0,1-t)**1.7); p.location=(lerp(1.4,0,t),0,-lo.z+z); p.rotation_euler=(math.radians(lerp(5,0,t)),math.radians(lerp(-3,0,t)),math.radians(38-8*t))
        for k,q in enumerate(du): s=max(.02,(t-.15)*1.25); q.scale.x=(8+k)*s; q.scale.z=2.6*s; q.location.x=(-3.2,3.2,0)[k]*(.5+s)
        look(cam,(lerp(-7.4,-5.8,t),lerp(-11.5,-10.4,t),lerp(1.4,1.1,t)),(0,0,lerp(4.6,3.2,t)),lerp(-4,1,t))
    return u,[p]
@scene('discovery',24,14)
def _(asp):
    stars(1.1,0); orbit_earth(60,(-8,58,-58),(35,10,200)); p,o=load(SI+'discovery_full.glb',4.6)
    import bmesh                      # the museum orbiter stands on its wheels: remove everything below the belly line, in orbit the gear is up
    for x in [x for x in o if x.type=='MESH']:
        M=np.array(x.matrix_world)*1.0; bm=bmesh.new(); bm.from_mesh(x.data); bm.verts.ensure_lookup_table(); v=np.array([w.co[:] for w in bm.verts])@M[:3,:3].T+M[:3,3]; v/=.46; low=(v[:,2]<-1.05-.0698*(v[:,1]+4)-.05)&(v[:,1]<2.0); f=[q for q in bm.faces if any(low[w.index] for w in q.verts)]; print('GEAR faces removed',len(f),'of',len(bm.faces),flush=True); bmesh.ops.delete(bm,geom=f,context='FACES'); bm.to_mesh(x.data); bm.free()
    sun((-.65,.55,-.55),6.2,.5,(1,.96,.9)); area((4,-5,3),500,3,(1,.97,.94)); area((-4,-2,-2),130,3,(.4,.6,1)); cam=camera(42 if asp>1 else 30)
    def u(t,i): p.location=(lerp(-.7,.5,t),lerp(1.2,0,t),lerp(-.2,.15,t)); p.rotation_euler=(math.radians(-4),math.radians(lerp(-24,-10,t)),math.radians(lerp(204,222,t))); look(cam,(lerp(1.4,.4,t),lerp(-6.2,-5.0,t),lerp(1.6,1.0,t)),(0,0,0),lerp(6,-3,t) if asp>1 else lerp(60,44,t))
    return u,[p]
@scene('iss',24,12)
def _(asp):
    stars(1.1,30); orbit_earth(70,(10,60,-70),(20,-10,40)); p,o=load('nasa3d/iss.glb',7.0); sun((-.6,.6,-.5),6,.5,(1,.96,.9)); area((5,-6,3),700,4,(1,.96,.9)); area((-5,-3,-3),240,4,(.4,.6,1)); cam=camera(40 if asp>1 else 28)
    def u(t,i): p.rotation_euler=(math.radians(18),math.radians(-12),math.radians(lerp(18,44,t))); look(cam,(lerp(2.2,-.6,t),lerp(-7.6,-6.1,t),lerp(1.7,.8,t)),(0,0,0),lerp(8,-5,t) if asp>1 else lerp(62,48,t))
    return u,[p]
@scene('ingenuity',24,14)
def _(asp):
    sd=(-.6,.8,.35); sky(sd,(.62,.42,.27),(.42,.30,.21),suncol=(.9,.85,.85),disc=2,glow=10,gstr=.35,power=.6); sun(-Vector(sd),4.6,.6,(1,.92,.82)); g=noise_mat('mars',(.20,.085,.04),(.36,.17,.085),1.6,.97,0,.8,9); f=lambda X,Y:.05*fbm(X,Y,3,5,.6)+5*np.clip(fbm(X,Y,6,5,.02),0,None)*np.clip((Y-25)/30,0,1); terrain(200,340,f,g,cy=80); r=RS(6)
    for q in range(130): x,y,s=r.uniform(-9,9),r.uniform(-1.5,20),abs(r.normal())*.09+.02; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=s,location=(x,y,float(f(np.array([x]),np.array([y]))[0])+s*.2)); o=bpy.context.object; o.scale=(r.uniform(.7,1.4),r.uniform(.7,1.3),r.uniform(.4,.8)); o.rotation_euler=r.uniform(0,3,3); o.data.materials.append(g)
    p,o=load('nasa3d/ing.glb',1.25); lo,hi=bbox(o); area((2.5,-3,2),90,1.6,(1,.93,.85)); print('ING',[(q.name,[round(v,2) for v in q.dimensions]) for q in o if q.type=='MESH'][:14],flush=True); cam=camera(45 if asp>1 else 32)
    def u(t,i): p.location=(0,0,-lo.z+lerp(.12,1.15,ease(t))); p.rotation_euler=(math.radians(lerp(0,-4,t)),math.radians(2),math.radians(28+10*t)); look(cam,(lerp(-1.3,-.9,t),-2.55,lerp(.35,.55,t)),(0,0,lerp(.52,1.25,t)),lerp(-3,2,t))
    return u,[p]
@scene('webb',24,14)
def _(asp):
    stars(1.7,140); p,o=load('nasa3d/webb.glb',4.4); p.rotation_euler=(0,0,math.pi+.75);
    for m in bpy.data.materials:       # the mirrors are gold-coated beryllium; NASA's web model paints them flat yellow
        b=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None) if m.node_tree else None
        if b and b.inputs['Base Color'].default_value[0]>.7 and b.inputs['Base Color'].default_value[2]<.15: b.inputs['Base Color'].default_value=(.92,.50,.095,1); b.inputs['Metallic'].default_value=.55; b.inputs['Roughness'].default_value=.30
    sun((.15,-.55,.75),4.5,.5,(1,.96,.9)); area((3.4,-4,3),900,1.8,(1,.94,.85)); area((-4,-2,1),420,2,(.55,.7,1)); area((0,3,3),500,2,(.7,.8,1)); cam=camera(42 if asp>1 else 30); print('WEBB',[round(v,2) for v in (bbox(o)[1]-bbox(o)[0])],flush=True)
    def u(t,i): a=math.radians(lerp(-46,-14,t)); d=lerp(6.6,4.9,ease(t)); look(cam,(d*math.sin(a),-d*math.cos(a),lerp(.4,1.3,t)),(0,0,.25),lerp(-9,3,t))
    return u,[]
@scene('crowd',96,10,.22)
def _(asp):
    """8,300 walking figures, one per million people. They start in everyday clothes; as the camera climbs, their colours turn into the Artemis II photograph of Earth."""
    from PIL import Image
    im=np.asarray(Image.open('media/earthdisc.png').convert('RGB')).astype(float)/255; S0=im.shape[0]; N=8300; RAD=53.0; bpy.context.scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.010,.012,.020,1)
    EMS=[]; MIX=[]
    def attr(name,own,rough=.85,gain=1.0):
        """instance colour: own everyday colour -> its pixel of the Earth photo"""
        m=mat(name,(.5,.5,.5),rough); t=m.node_tree; b_=t.nodes['Principled BSDF']; A_=[]
        for q in(own,'col'): x=nd(t,'Attribute'); x.attribute_type='INSTANCER'; x.attribute_name=q; A_.append(x)
        mx=nd(t,'Mix'); mx.data_type='RGBA'; mx.inputs[0].default_value=0; ci=[i for i in mx.inputs if i.type=='RGBA']; t.links.new(A_[0].outputs['Color'],ci[0]); t.links.new(A_[1].outputs['Color'],ci[1]); co=[o_ for o_ in mx.outputs if o_.type=='RGBA'][0]
        t.links.new(co,b_.inputs['Base Color']); t.links.new(co,b_.inputs['Emission Color']); b_.inputs['Emission Strength'].default_value=0; EMS.append((b_.inputs['Emission Strength'],gain)); MIX.append(mx.inputs[0]); return m
    c1=attr('top','c1'); c2=attr('bottom','c2',.9,.8); hr=attr('hair','hc',.8); k=skins(); r=RS(1); bt=mat('shoe',(.03,.03,.035),.7); TA,TL=G.TORSO+G.ARMS,G.TORSO+G.LEGS; shoes=('body',-.01,.055,['LeftFoot','RightFoot','LeftToeBase','RightToeBase','LeftLeg','RightLeg'],.014,0,bt)
    top=lambda o=.036:('helper-tights',.50,.865,TA,o+.006,0,c1,7); leg=lambda o=.034,hi=.58:('helper-tights',.060,hi,TL,o,0,c2,5); hem=lambda lo,fl,o=.040,m=c1:('helper-skirt',lo,.64,None,o+.022,fl,m,24)
    W=[('07_01',dict(gender='male',race=(1,0,0)),'af',[top(),leg(),hem(.445,.018)]),('08_01',dict(gender='female',race=(0,1,0)),'gr',[top(.030),hem(.24,.085,.036),leg(.012)]),('35_01',dict(gender='male',race=(0,0,1)),'gr',[top(.044),leg(),hem(.33,.050,.048)]),('02_01',dict(gender='female',race=(1,0,0)),'af',[top(.030),hem(.10,.080,.036,c1),leg(.010)]),
       ('07_02',dict(gender='male',race=(0,1,0)),'eg',[top(.038),leg(.038),hem(.43,.022)]),('12_01',dict(gender='female',race=(0,0,1)),'gr',[top(.034),hem(.28,.095,.038,c2),leg(.012)]),('08_02',dict(gender='male',age='child',race=(.4,.3,.3)),'eg',[top(.034),leg(.030),hem(.44,.02)]),('07_03',dict(gender='female',age='old',race=(.2,.4,.4)),'eg',[top(.040),hem(.16,.065,.044),leg(.012)])]; P=[];C=[]
    for q,(m_,kw,sk,gm) in enumerate(W):
        p=Person(m_,k[sk],gm+[shoes],start=6+q*7,hair=hr,muscle=.5,weight=.5,**kw); cc=bpy.data.collections.new(f'p{q}')
        def mv(o):
            for c0 in list(o.users_collection): c0.objects.unlink(o)
            cc.objects.link(o); [mv(ch) for ch in o.children]
        mv(p.root); P.append(p); C.append(cc)
    L=lambda *v:tuple(x/255 for x in v); TOPS=[L(*v) for v in((158,48,44),(186,112,48),(206,172,84),(62,104,72),(48,92,112),(48,66,112),(98,62,102),(226,224,216),(196,196,192),(70,72,78),(34,36,42),(104,62,50),(120,150,166),(92,130,150),(148,156,96),(176,92,102),(58,60,66),(210,212,208),(44,50,72),(134,138,142))]; BOTS=[L(*v) for v in((34,40,58),(46,56,84),(58,52,46),(24,25,28),(96,84,66),(120,116,108),(70,42,38),(40,60,56))]; HAIR=[L(*v) for v in((14,11,10),(22,16,12),(34,22,14),(58,36,20),(90,60,34),(150,144,138),(16,14,14),(26,18,14))]
    E=[]; ga=math.pi*(3-math.sqrt(5)); lin=lambda c:[max(0,v)**2.2 for v in c]; X0,Y0=0,-(RAD-13.5)
    for n in range(N):
        rr=RAD*math.sqrt((n+.5)/N); a=n*ga; x,y=rr*math.cos(a),rr*math.sin(a); u_,v_=(x/RAD*.5+.5)*(S0-1),(.5-y/RAD*.5)*(S0-1); c=im[max(0,int(v_)-2):int(v_)+3,max(0,int(u_)-2):int(u_)+3].reshape(-1,3).mean(0); c=np.clip(c,0.008,1)**2.2
        e=bpy.data.objects.new('i',None); bpy.context.collection.objects.link(e); e.instance_type='COLLECTION'; w=r.randint(0,8); e.instance_collection=C[w]; e['col']=[float(v) for v in np.clip(c*1.25,0,1)]; j=r.uniform(.8,1.1); e['c1']=[v*j for v in lin(TOPS[r.randint(len(TOPS))])]; e['c2']=lin(BOTS[r.randint(len(BOTS))]); e['hc']=lin((.62,.61,.60) if w==7 else HAIR[r.randint(len(HAIR))])
        e.location=(x+r.uniform(-.12,.12),y+r.uniform(-.12,.12),0); e.rotation_euler=(0,0,r.uniform(-.10,.10)); z=r.uniform(.95,1.05); e.scale=(z,z,z); e.empty_display_size=.01; E.append(e)
    g=mat('g',(.012,.013,.017),1.0); g.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=0; bpy.ops.mesh.primitive_plane_add(size=1600); bpy.context.object.data.materials.append(g); sun((-.45,.55,-.70),3.4,1.5,(1,.93,.84)); sun((.6,-.4,-.5),.8,4,(.6,.75,1)); cam=camera(35)
    ZT=RAD*2/ .8074 /(2*math.tan(math.atan(36/asp/2/35))) if asp>1 else RAD*2/(2*(1920/36*50)/math.sqrt(LOOP['d']**2-1)/1080)/(2*math.tan(math.atan(36*asp/2/35)))      # portrait: the disc ends at exactly the opening cell's size
    def u(t,i):
        s=i/30
        for p in P: p.update(min(2.2,s*.72)); c=p.v[p.bi].mean(0); p.root.location=(-c[0],-c[1],0); p.root.rotation_euler=(0,0,0)
        q=ease(min(1,max(0,(i+2)/84))); h=math.exp(lerp(math.log(3.3),math.log(ZT),q)); back=lerp(Y0-3.0,0,min(1,q*1.15)**1.6); b=max(0,1-q*1.12); f=ease(min(1,max(0,(q-.16)/.42)))
        for x in MIX: x.default_value=f
        for x,gn in EMS: x.default_value=lerp(.0,5.2,min(1,max(0,(q-.35)/.6))**1.5)*gn
        look(cam,(0,back,h),(0,back+.001+13*b+.02,1.15*b),0)
    return u,[]
@scene('mind',36,20,.3)
def _(asp):
    """A language model at work: six words go in on the left, activity passes from layer to layer, and on the third beat the predicted next word lights up.
    Rows are word positions, columns are layers. Links only run from earlier words to later ones, as in a real transformer."""
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.0035,.0035,.0065,1); r=RS(7); WORDS=['make','an','edit','of','all','of']; NL,NP,NF=8,6,6; DX,DZ,DY=.76,.64,.44; X0=-3.72; ZT=2.90; TALL=asp<1; SX,SZ=1.0,.335; ZL=1.1725
    X=lambda l:X0+l*DX; Z=lambda p:ZT-p*DZ; at=(lambda l,p,f:(X(l),Y(f),Z(p))) if not TALL else (lambda l,p,f:((p-2.5)*SX,Y(f),ZL-l*SZ)); Y=lambda f:(f-(NF-1)/2)*DY      # portrait: words across the top, layers run downwards
    # one shader for everything: dark until the wave front passes, a bright crest, then each unit keeps its own activation
    def live(name,base,keep,crest):
        m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; b_=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); b_.inputs['Base Color'].default_value=(.045,.05,.07,1); b_.inputs['Roughness'].default_value=.35
        g=nd(t,'NewGeometry'); sx=nd(t,'SeparateXYZ'); t.links.new(g.outputs['Position'],sx.inputs[0]); w=nd(t,'Value'); d=nd(t,'Math',operation='ADD' if TALL else 'SUBTRACT'); t.links.new(w.outputs[0],d.inputs[0]); t.links.new(sx.outputs['Z' if TALL else 'X'],d.inputs[1]); a=nd(t,'Attribute'); a.attribute_name='act'
        lit=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); lit.inputs[1].default_value=-.15; lit.inputs[2].default_value=.75; t.links.new(d.outputs[0],lit.inputs[0]); q=nd(t,'Math',operation='DIVIDE'); q.inputs[1].default_value=.50; t.links.new(d.outputs[0],q.inputs[0]); q2=nd(t,'Math',operation='MULTIPLY'); t.links.new(q.outputs[0],q2.inputs[0]); t.links.new(q.outputs[0],q2.inputs[1]); q3=nd(t,'Math',operation='MULTIPLY'); q3.inputs[1].default_value=-1; t.links.new(q2.outputs[0],q3.inputs[0]); cr=nd(t,'Math',operation='EXPONENT'); t.links.new(q3.outputs[0],cr.inputs[0])
        k1=nd(t,'Math',operation='MULTIPLY'); t.links.new(lit.outputs[0],k1.inputs[0]); t.links.new(a.outputs['Fac'],k1.inputs[1]); k2=nd(t,'Math',operation='MULTIPLY_ADD'); k2.inputs[1].default_value=keep; k2.inputs[2].default_value=base; t.links.new(k1.outputs[0],k2.inputs[0]); c1=nd(t,'Math',operation='MULTIPLY_ADD'); c1.inputs[1].default_value=.75; c1.inputs[2].default_value=.25; t.links.new(a.outputs['Fac'],c1.inputs[0]); c2=nd(t,'Math',operation='MULTIPLY'); t.links.new(cr.outputs[0],c2.inputs[0]); t.links.new(c1.outputs[0],c2.inputs[1]); c3=nd(t,'Math',operation='MULTIPLY_ADD'); c3.inputs[1].default_value=crest; t.links.new(c2.outputs[0],c3.inputs[0]); t.links.new(k2.outputs[0],c3.inputs[2])
        mx=nd(t,'Mix'); mx.data_type='RGBA'; ci=[i for i in mx.inputs if i.type=='RGBA']; ci[0].default_value=(1,.23,.06,1); ci[1].default_value=(1,.70,.40,1); t.links.new(c2.outputs[0],mx.inputs[0]); t.links.new([o_ for o_ in mx.outputs if o_.type=='RGBA'][0],b_.inputs['Emission Color']); t.links.new(c3.outputs[0],b_.inputs['Emission Strength']); return m,w.outputs[0]
    def cloud(name,V,F,A,m): o=mesh_obj(name,V,F,m); at=o.data.attributes.new('act','FLOAT','POINT'); at.data.foreach_set('value',np.asarray(A,np.float32)); return o
    act=np.zeros((NL,NP,NF))
    for l in range(NL):
        for p in range(NP):
            for f in range(NF): act[l,p,f]=min(1,(r.uniform(0,1)**2.2)*(.75+.75*(p==NP-1)*l/(NL-1))+.05)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1); io=bpy.context.object; iv=np.array([v.co[:] for v in io.data.vertices]); fi=[tuple(q.vertices) for q in io.data.polygons]; bpy.data.objects.remove(io); V=[];F=[];A=[]
    for l in range(NL):
        for p in range(NP):
            for f in range(NF): n=len(V)*len(iv); V.append(iv*(.058+.040*act[l,p,f])+at(l,p,f)); F+=[tuple(n+i for i in q) for q in fi]; A+=[act[l,p,f]]*len(iv)
    mn,wn=live('unit',.085,2.1,7.5); cloud('units',np.concatenate(V),F,A,mn)
    EV_=[];EF=[];EA=[]
    def link(a,b,rad,s):
        a,b=np.array(a,float),np.array(b,float); d=b-a; d/=np.linalg.norm(d); u=np.cross(d,(0,0,1.)); u/=np.linalg.norm(u)+1e-9; v=np.cross(d,u); n=len(EV_)
        for e in(a,b):
            for j in range(5): c=2*math.pi*j/5; EV_.append(e+rad*(math.cos(c)*u+math.sin(c)*v)); EA.append(s)
        for j in range(5): EF.append((n+j,n+(j+1)%5,n+5+(j+1)%5,n+5+j))
    for l in range(NL-1):
        for p in range(NP):
            for f in range(NF): link(at(l,p,f),at(l+1,p,f),.0065,.35*act[l,p,f]+.05)
            for q in range(p):
                for _ in range(3): f,g_=r.randint(NF),r.randint(NF); link(at(l,q,f),at(l+1,p,g_),.0060,act[l,q,f]*act[l+1,p,g_]*1.1+.03)
    for f in range(NF): link(at(NL-1,NP-1,f),(X(NL-1)+.42,0,Z(NP-1)) if not TALL else (2.5*SX,0,ZL-(NL-1)*SZ-.30),.0085,.9)      # only the last word's row produces the next word
    ml,wl=live('link',.030,1.25,3.6); cloud('links',np.array(EV_),EF,EA,ml)
    fo=bpy.data.fonts.load(os.path.abspath('fonts/inter-tight-800.ttf'))
    def word(tx,size,loc,al,col,st):
        c=bpy.data.curves.new('w','FONT'); c.body=tx; c.font=fo; c.size=size; c.align_x=al; c.align_y='CENTER'; c.extrude=.015*size; o=bpy.data.objects.new('w',c); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(math.pi/2,0,0); m=mat('w'+tx,(0,0,0),1.0,emit=col,estr=st); next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Specular IOR Level'].default_value=0; c.materials.append(m); return o,next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Emission Strength']
    IN=[word(w_,.54,(X0-.56,0,Z(p)-.02),'RIGHT',(1,.88,.74),1.0) if not TALL else word(w_,.44,((p-2.5)*SX+(.10 if p==0 else 0),0,ZL+.48),'CENTER',(1,.88,.74),1.0) for p,w_ in enumerate(WORDS)]; OUT,oe=word('humanity',.93,(X(NL-1)+.58,0,Z(NP-1)-.02),'LEFT',(1,.42,.15),0) if not TALL else word('humanity',1.0,(2.5*SX+.26,0,ZL-(NL-1)*SZ-.68),'RIGHT',(1,.42,.15),0)
    # far behind: words from this film, the human writing a model learns from
    BG=[]
    for w_ in ('fire writing pyramid stonehenge law bronze temple empire mosaic army mountain republic cross arena city book voyage tapestry crusade khan gold plague bible ocean fresco island globe gravity freedom revolution vaccine railway telegraph light flight trench tank vote penicillin crash depression airship ruins harbor winter beach flag atom peace nation sound helix summit satellite orbit crisis dream moon wall telescope web station tower desert phone booster virus helicopter refuge deep field'.split()*3):
        o,_e=word(w_,r.uniform(.34,.95),(r.uniform(-15,17),r.uniform(8,24),r.uniform(-6.5,9.5)) if not TALL else (r.uniform(-9,9),r.uniform(8,24),r.uniform(-21,9)),'CENTER',(.42,.50,.78),r.uniform(.035,.11)); BG.append((o,o.location.copy(),r.uniform(.5,1.4)))
    area((-5,-7,5),620,4,(.50,.62,1)); area((7,-6,-2),240,3,(.8,.7,1)); cam=camera(44); cam.data.dof.use_dof=True; cam.data.dof.aperture_fstop=.17
    def u(t,i):
        w=lerp(X0-1.6,X(NL-1)+1.0,ease(min(1,max(0,(i-1)/26.0)))) if not TALL else lerp(-ZL-1.3,-(ZL-(NL-1)*SZ)+1.0,ease(min(1,max(0,(i-1)/26.0)))); wn.default_value=w; wl.default_value=w
        for k,(o,e) in enumerate(IN): e.default_value=1.15+1.5*math.exp(-((i-k*.8)/2.2)**2)
        z=i-24; oe.default_value=0 if z<-1.2 else lerp(0,4.6,min(1,(z+1.2)/1.2))*(1+.7*math.exp(-max(0,z)/3.0)); k=1e-4 if z<-1.2 else 1+.10*math.exp(-max(0,z)/2.6)-.10*max(0,-z/1.2); OUT.scale=(k,k,k)
        for o,p0,v in BG: o.location.x=p0.x+v*(t-.5)*1.6
        L=(lerp(-2.6,.5,ease(t)),lerp(-15.2,-14.2,t),lerp(3.4,2.3,t)); T_=(lerp(-.10,.05,t),0,.42)
        if TALL: L=(lerp(-2.3,1.3,ease(t)),lerp(-14.3,-13.4,t),lerp(2.7,1.5,t)); T_=(lerp(.02,.10,t),0,lerp(.02,-.02,t))
        look(cam,L,T_,lerp(-1.4,.8,t)); cam.data.dof.focus_distance=(Vector(L)-Vector(T_)).length-.3
    return u,[]
if __name__=='__main__': run(sys.argv[1:])
