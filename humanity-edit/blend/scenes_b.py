import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from world import *; from scenes_a import skins,hair
G=Garment; HOLD=dict(LeftArm=(.30,-.80,.52),LeftForeArm=(-.62,.25,.74),RightArm=(-.32,-.86,.40),RightForeArm=(.48,.10,.87),LeftHand=(-.6,.3,.74),RightHand=(.4,.2,.89))
def spear(L=2.1,r=.014,m=None,tm=None): return rod('spear',L,r,m or mat('wood',(.12,.07,.035),.8),.16,tm or mat('flint',(.05,.05,.055),.5))
def acacia(x,y,h,m,seed=0):
    r=RS(seed); base=Vector((x,y,0)); top=base+Vector((r.uniform(-.5,.5),0,h*.72)); cyl(base,top,h*.028,m,8,h*.016); L=[]
    for k in range(9):
        a=r.uniform(-1,1); e=top+Vector((a*h*.62,r.uniform(-.3,.3)*h,h*r.uniform(.12,.26))); cyl(top-Vector((0,0,h*.12*abs(a))),e,h*.012,m,6,h*.004)
        for j in range(5): 
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=e+Vector((r.uniform(-.2,.2)*h,r.uniform(-.2,.2)*h,r.uniform(-.02,.07)*h))); o=bpy.context.object; o.scale=(h*r.uniform(.10,.2),h*r.uniform(.1,.2),h*r.uniform(.022,.045)); o.data.materials.append(m)
def grass(n,xr,yr,hr,m,seed=0,zf=lambda x,y:0):
    r=RS(seed); V=[];F=[]
    for k in range(n):
        x,y=r.uniform(*xr),r.uniform(*yr); h=r.uniform(*hr); b=r.uniform(-.35,.35)*h; w=.006+.004*h; z=zf(x,y); i=len(V); V+=[(x-w,y,z),(x+w,y,z),(x+b*.45+w*.7,y,z+h*.6),(x+b*.45-w*.7,y,z+h*.6),(x+b,y,z+h)]; F+=[(i,i+1,i+2,i+3),(i+3,i+2,i+4)]
    return mesh_obj('grass',V,F,m,False)
def hominins(ms,seed=0,spears=True):
    k=skins(); hm=hair(); hide=noise_mat('hide',(.10,.055,.03),(.24,.14,.075),9,.95,0,.6); r=RS(seed); P=[]
    for i,(mo,st,kw,sp) in enumerate(ms):
        fem=kw.get('gender')=='female'; g=[('helper-skirt',.38 if not fem else .33,.62,None,.012,.03,hide)]+([('helper-tights',.55,.81,G.TORSO,.012,0,hide)] if fem or i%2 else [])
        p=Person(mo,k['af'],g,start=st,hair=hm,race=(1,0,0),**kw)
        if sp and spears: p.attach(spear(1.9+.2*(i%2)),'RightHand',T(0,0,-.07)@T(0,0,0,r.uniform(-12,12),r.uniform(-10,10)))
        P.append(p)
    return P
WALK=[('07_01',10,dict(gender='male',muscle=.75,weight=.35),1),('08_01',10,dict(gender='female',muscle=.6,weight=.4),0),('35_01',10,dict(gender='male',muscle=.8,weight=.4),1),('02_01',20,dict(gender='female',age='old',muscle=.45,weight=.4),0),('07_02',10,dict(gender='male',muscle=.7,weight=.3),1),('12_01',10,dict(gender='female',muscle=.6,weight=.35),0),('08_02',10,dict(gender='male',age='child',muscle=.5,weight=.4),0)]
@scene('sapiens',24,14)
def _(asp):
    sd=(-.10,1,.055); sky(sd,(1.25,.42,.09),(.20,.075,.10),suncol=(1,.62,.25),disc=.99905,glow=42,gstr=1.5,dstr=26,power=.36); sun(-Vector(sd),6,1.5,(1,.55,.25)); blk=mat('blk',(.012,.008,.006),.95)
    zf=lambda x,y:.16*np.sin(x*.34+.6)+.05*np.sin(x*1.3)-.02*(y-6)*(y>6); terrain(90,240,lambda X,Y:.16*np.sin(X*.34+.6)+.05*np.sin(X*1.3)-.02*np.clip(Y-6,0,None)-.35*np.clip(4-Y,0,None)*.3,noise_mat('soil',(.02,.011,.006),(.05,.028,.014),2,.98,0,.6),cy=30)
    grass(5200,(-13,13),(3.6,6.6),(.10,.5),blk,1,zf); grass(900,(-6,6),(-3.0,-1.6),(.15,.65),blk,2,lambda x,y:-.75); acacia(8.6,26,6.2,blk,3); acacia(-15,40,7.5,blk,8); acacia(23,60,8,blk,11)
    P=hominins(WALK,1); X=[2.7,1.35,.1,-1.15,-2.45,-3.5,.72]; Y=[6.3,6.7,6.1,6.6,6.2,6.8,5.7]
    for k in range(5): puff((-8+k*4,14+k*3,1.2),(16,3.4),(1,.5,.18),.20,k,1.2,.35)
    cam=camera(40 if asp>1 else 30)
    def u(t,i):
        for p,x,y in zip(P,X,Y): p.update(i/30); px=x+.15; p.place(px,y,float(zf(px+1.1*i/30,y)),-90)
        look(cam,(lerp(.9,1.7,t),-3.2,.28),(lerp(.35,1.25,t),6,1.12),0)
    return u,[]
@scene('sapiens2',24,16)
def _(asp):
    sd=(.42,1,.16); sky(sd,(1.0,.46,.16),(.16,.14,.22),suncol=(1,.66,.32),disc=.9991,glow=24,gstr=1.2,dstr=18,power=.4); sun(-Vector(sd),9,1.2,(1,.62,.32)); area((-3.5,-3.2,3),120,3,(1,.72,.5)); blk=mat('gr',(.16,.09,.035),.95)
    terrain(80,200,lambda X,Y:.05*fbm(X,Y,2,4,.5),noise_mat('soil',(.07,.04,.02),(.14,.085,.045),2,.98,0,.6),cy=25); grass(6500,(-9,9),(1.2,16),(.15,.7),blk,4); acacia(-9,30,7,mat('b',(.02,.013,.008),.95),5); acacia(12,44,8,mat('b',(.02,.013,.008),.95),6)
    P=hominins([WALK[0],WALK[2],WALK[1],WALK[4],WALK[5],WALK[3]],7); X=[-.42,.62,-1.35,1.75,.1,-2.4]; Y=[3.3,4.3,4.9,5.4,6.4,6.6]
    for k in range(5): puff((-6+k*3,9+k*2,1.0),(12,3),(1,.55,.25),.22,k+3,1.3,.30)
    cam=camera(48 if asp>1 else 34); cam.data.dof.use_dof=True; cam.data.dof.aperture_fstop=2.2
    def u(t,i):
        for p,x,y in zip(P,X,Y): p.update(i/30); p.place(x,y,0,180)
        cam.data.dof.focus_distance=lerp(3.6,2.9,t); look(cam,(lerp(.35,.15,t),lerp(-.9,-.75,t),1.02),(-.12,3.0,1.36),0)
    return u,[]
@scene('fire',48,20)
def _(asp):
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.006,.008,.016,1); rock=noise_mat('cave',(.055,.042,.032),(.15,.115,.085),1.3,.95,0,1.0,9)
    w=terrain(12,150,lambda X,Y:.55*fbm(X,Y,9,6,.42)+.35*fbm(X,Y,4,4,1.4,.5,True),rock); w.rotation_euler=(math.pi/2,0,0); w.location=(0,3.3,2.6); terrain(16,150,lambda X,Y:.05*fbm(X,Y,3,5,.9),noise_mat('floor',(.03,.022,.016),(.08,.06,.043),3,.97,0,.9))
    k=skins(); hm=hair(); hide=noise_mat('hide',(.10,.055,.03),(.24,.14,.075),9,.95,0,.6); sk=lambda f:[('helper-skirt',.38 if not f else .34,.62,None,.012,.02,hide),('helper-tights',.55,.80,G.TORSO,.012,0,hide)]
    P=[Person('139_06',k['af'],sk(0),start=520,hair=hm,race=(1,0,0),gender='male',muscle=.75,weight=.4),Person('139_08',k['af'],sk(1),start=420,hair=hm,race=(1,0,0),gender='female',muscle=.55,weight=.45),Person('02_01',k['af'],sk(0),start=1,speed=.12,hair=hm,race=(1,0,0),gender='male',muscle=.7,weight=.35),Person('111_34',k['af'],sk(1),start=20,speed=.12,hair=hm,race=(1,0,0),gender='female',age='old',muscle=.45,weight=.4)]
    P[2].attach(spear(2.0),'RightHand',T(0,0,.1))
    r=RS(3); st=noise_mat('st',(.04,.035,.03),(.10,.09,.08),6,.95,0,.6); wd=noise_mat('wd',(.03,.018,.01),(.08,.045,.02),9,.95,0,.6)
    for a in np.linspace(0,2*np.pi,11)[:-1]: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.085+.03*r.rand(),location=(.34*math.cos(a),.34*math.sin(a),.05)); o=bpy.context.object; o.scale=(1,r.uniform(.7,1.2),.75); o.data.materials.append(st)
    for q in range(7): a=q*.9; cyl((.27*math.cos(a),.27*math.sin(a),.03),(-.06*math.cos(a),-.06*math.sin(a),.24),.022,wd,8)
    FL=[]
    for q in range(4):   # noise-driven flame sheets
        m=bpy.data.materials.new('fl'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); out=nd(t,'OutputMaterial'); tr=nd(t,'BsdfTransparent'); em=nd(t,'Emission'); c=nd(t,'TexCoord'); mp=nd(t,'Mapping'); mp.inputs['Scale'].default_value=(4.2,4.2,1.9); t.links.new(c.outputs['Object'],mp.inputs[0]); no=nd(t,'TexNoise',noise_dimensions='4D'); no.inputs['Scale'].default_value=1.5; no.inputs['Detail'].default_value=5; no.inputs['Distortion'].default_value=.6; t.links.new(mp.outputs[0],no.inputs['Vector']); no.inputs['W'].default_value=q*7.3
        sx=nd(t,'SeparateXYZ'); t.links.new(c.outputs['Object'],sx.inputs[0]); w1=nd(t,'Math',operation='SUBTRACT'); w1.inputs[1].default_value=.5; t.links.new(no.outputs['Fac'],w1.inputs[0]); w2=nd(t,'Math',operation='MULTIPLY'); t.links.new(w1.outputs[0],w2.inputs[0]); zz=nd(t,'MapRange'); zz.inputs[2].default_value=1; zz.inputs[3].default_value=.15; zz.inputs[4].default_value=1.05; t.links.new(sx.outputs['Z'],zz.inputs[0]); t.links.new(zz.outputs[0],w2.inputs[1]); xa=nd(t,'Math',operation='ADD'); t.links.new(sx.outputs['X'],xa.inputs[0]); t.links.new(w2.outputs[0],xa.inputs[1]); ab=nd(t,'Math',operation='ABSOLUTE'); t.links.new(xa.outputs[0],ab.inputs[0])
        wd_=nd(t,'ValToRGB'); e=wd_.color_ramp.elements; e[0].position=0; e[0].color=(.55,)*3+(1,); e[1].position=1; e[1].color=(0,0,0,1); e.new(.18).color=(.8,.8,.8,1); e.new(.55).color=(.42,.42,.42,1); t.links.new(sx.outputs['Z'],wd_.inputs[0]); hw=nd(t,'Math',operation='MULTIPLY'); hw.inputs[1].default_value=.42; t.links.new(wd_.outputs[0],hw.inputs[0]); dv=nd(t,'Math',operation='DIVIDE'); t.links.new(ab.outputs[0],dv.inputs[0]); t.links.new(hw.outputs[0],dv.inputs[1]); bd=nd(t,'MapRange',interpolation_type='SMOOTHSTEP'); bd.inputs[1].default_value=1.0; bd.inputs[2].default_value=.35; t.links.new(dv.outputs[0],bd.inputs[0])
        cr=nd(t,'ValToRGB'); e=cr.color_ramp.elements; e[0].color=(.8,.06,.005,1); e[1].color=(1,.74,.30,1); e.new(.5).color=(1,.27,.03,1); t.links.new(bd.outputs[0],cr.inputs[0]); t.links.new(cr.outputs[0],em.inputs[0]); es=nd(t,'Math',operation='MULTIPLY'); es.inputs[1].default_value=9; t.links.new(bd.outputs[0],es.inputs[0]); t.links.new(es.outputs[0],em.inputs[1]); mx=nd(t,'MixShader'); t.links.new(bd.outputs[0],mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(em.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],out.inputs[0])
        o=mesh_obj('flame',[(-.6,0,0),(.6,0,0),(.6,0,1),(-.6,0,1)],[(0,1,2,3)],m,False); o.location=((q-1.5)*.05,(q-1.5)*.05,.05); o.scale=(.62-.05*q,1,.92-.13*q); o.visible_shadow=False; o['bill']=1; FL.append((mp,no,q))
    L=[bpy.data.objects.new('L',bpy.data.lights.new('L','POINT')) for _ in range(2)]
    for l in L: bpy.context.collection.objects.link(l); l.data.color=(1,.42,.13); l.data.shadow_soft_size=.10
    em=mat('emb',(1,.4,.1),.5,emit=(1,.35,.06),estr=16); EM=[]
    for q in range(46): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.0065); o=bpy.context.object; o.data.materials.append(em); EM.append((o,r.uniform(0,1),r.uniform(-.2,.2),r.uniform(-.2,.2),r.uniform(.5,1.2),r.uniform(0,6)))
    PL=[(-1.00,.02,-84),(1.02,.05,80),(-1.45,1.30,-128),(1.50,1.35,132)] if asp>1 else [(-.80,.10,-80),(.82,.12,77),(-.44,1.36,-160),(.60,1.62,160)]; cam=camera(38 if asp>1 else 25)
    def u(t,i):
        s=i/30
        for p,(x,y,yw) in zip(P,PL): p.update(s); c=p.v[p.bi].mean(0); a=math.radians(yw); p.place(x-(c[0]*math.cos(a)-c[1]*math.sin(a)),y-(c[0]*math.sin(a)+c[1]*math.cos(a)),.0,yw)
        for mp,no,q in FL: mp.inputs['Location'].default_value=(q*3.1,0,-s*(3.0+.4*q)); no.inputs['W'].default_value=q*7.3+s*1.6
        fk=1+.16*math.sin(s*31)+.12*math.sin(s*47+1)+.1*math.sin(s*19+2); L[0].data.energy=150*fk; L[1].data.energy=80*(2-fk); L[0].location=(.04*math.sin(s*21),.04*math.cos(s*17),.42); L[1].location=(-.05*math.sin(s*15),-.03,.30)
        for o,ph,x,y,v,f in EM: q=(ph+s*v*.6)%1; o.location=(x*(1+q)+.12*math.sin(q*9+f),y*(1+q),.2+q*2.1); o.scale=(1-q*.7,)*3
        look(cam,(lerp(-.75,.35,ease(t)),lerp(-4.0,-3.35,t),lerp(1.05,.82,t)),(0,.35,lerp(.82,.74,t)))
    return u,[]
@scene('haulers',24,14)
def _(asp):
    sd=(-.75,.55,.42) if asp>1 else (-.42,.86,.40); sky(sd,(.95,.72,.45),(.20,.34,.62),suncol=(1,.85,.6),disc=.9993,glow=14,gstr=.7,dstr=20,power=.55); sun(-Vector(sd),6.5,.7,(1,.86,.66)); sand=noise_mat('sand',(.46,.33,.19),(.62,.47,.29),1.5,.97,0,.5,9); ter=terrain(600,300,lambda X,Y:.05*fbm(X,Y,3,4,.35)+1.2*np.clip(fbm(X,Y,8,4,.012),0,1)*(Y>40),sand,cy=230)
    # Khufu's pyramid only (c. 2560 BCE): 230.3 m base, 146.6 m design height, white casing going up over stepped core
    st=noise_mat('lime',(.60,.52,.38),(.76,.69,.54),.35,.9,0,.4,8); V=[];F=[]; B,Ht=230.3,146.6; n=64
    for k in range(n):
        z0,z1=k*Ht/n,(k+1)*Ht/n; f=(k/n); 
        if f>.72: break
        h=(1-f)*B/2; i=len(V); V+=[(a*h,b*h,z) for z in(z0,z1) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]; F+=[(i,i+1,i+5,i+4),(i+1,i+2,i+6,i+5),(i+2,i+3,i+7,i+6),(i+3,i,i+4,i+7),(i+4,i+5,i+6,i+7)]
    py=mesh_obj('khufu',V,F,st,False); py.location=(66,330,0); py.rotation_euler=(0,0,math.radians(8)); ramp=mesh_obj('ramp',[(-14,-330,0),(14,-330,0),(14,-60,52),(-14,-60,52),(-30,-330,0),(30,-330,0),(40,-60,0),(-40,-60,0)],[(0,1,2,3),(0,3,7,4),(1,5,6,2),(3,2,6,7)],sand,False); ramp.location=(66,330,0); ramp.rotation_euler=(0,0,math.radians(8))
    if asp<1:       # portrait looks back along the rope, so the team fills a tall frame; desert, ramp and pyramid swing round behind them
        ph=math.radians(79.4)
        for q_ in (py,ramp,ter): L_=q_.location.copy(); L_.rotate(Euler((0,0,ph))); q_.location=L_; q_.rotation_euler.z+=ph
    k=skins(); hm=hair(); lin=noise_mat('linen',(.62,.57,.47),(.78,.73,.62),20,.9,0,.15); mo=['07_01','08_01','35_01','07_02','08_02','02_01','12_01','16_15','07_03','08_03']; P=[]; aim=dict(LeftHand=(-.10,-.42,.90),RightHand=(.10,-.42,.90),LeftHandFinger1=(0,-.80,-.60),RightHandFinger1=(0,-.80,-.60),LThumb=(-.3,-.8,.4),RThumb=(.3,-.8,.4)); r=RS(4)
    for q in range(16): P.append((Person(mo[q%len(mo)],k['eg'],[('helper-skirt',.37,.60,None,.012,.03,lin)],start=8+int(r.randint(0,60)),speed=.72,aim=aim,lean=r.uniform(17,25),hair=hm,race=(.45,.15,.4),gender='male',muscle=r.uniform(.7,.95),weight=r.uniform(.3,.45)),(-1.5+.88*(q//2)*1.0,-.52 if q%2 else .52)))
    wd=noise_mat('wood',(.10,.06,.03),(.2,.125,.065),5,.9,0,.5); bl=noise_mat('blk',(.66,.58,.43),(.80,.73,.58),2,.92,0,.5,9); sl=[box((0,s*.55,.14),(3.0,.18,.24),wd,bevel=.03) for s in(1,-1)]+[box((x,0,.27),(.14,1.35,.1),wd) for x in(-1,0,1)]+[box((-.05,0,.80),(2.15,1.25,.95),bl,bevel=.035)]; sd_=bpy.data.objects.new('sled',None); bpy.context.collection.objects.link(sd_); [setattr(o,'parent',sd_) for o in sl]
    rp=mat('rope',(.35,.26,.14),.95); ZR=1.06; YR=.31
    def rope(sy):   # sledge -> first pair of hands -> level through every hand -> loose end
        X=[-3.15,-2.4,-1.7,-1.05]+[-1.05+.44*i for i in range(1,17)]+[6.35,6.75]; Z=[.36,.60,.83,ZR]+[ZR+.012*math.sin(i*2.1) for i in range(1,17)]+[ZR-.05,ZR-.30]; n=8; V=[];F=[]
        for x,z in zip(X,Z): V+=[(x,sy*YR+.017*math.cos(2*math.pi*j/n),z+.017*math.sin(2*math.pi*j/n)) for j in range(n)]
        for i in range(len(X)-1): F+=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for j in range(n)]
        return mesh_obj('rope',V,F,rp)
    R=[rope(s) for s in(1,-1)]
    dust=[puff((x,1.6,.35),(3.4,1.3),(.78,.62,.42),.42,i,2.2,.05) for i,x in enumerate((-5.5,-3.5,-1,1.5,4))]; cam=camera(32 if asp>1 else 24)
    def u(t,i):
        s=i/30; adv=.85*s; sd_.location=(-4.6+adv,0,0); [setattr(o,'location',(adv,0,0)) for o in R]
        for q,(p,(x,y)) in enumerate(P):
            side=1 if y>0 else -1; near,far=('Right','Left') if side>0 else ('Left','Right')      # rope runs along the inner side of each file
            def tg(c,sh):
                lx=y-side*YR; f=sh[near][1]; z=ZR+.05; return {near:((lx,f+.40,z),(side*.35,-.1,-1)),far:((lx-side*.03,f+.17,z),(-side*.75,-.1,-.8))}
            if not (FLAGS['light'] and hasattr(p,'v')): p.reach(s,tg)
            p.update(s); c=p.v[p.bi].mean(0); p.place(x+adv-c[1],y,0,-90)
        if asp>1: look(cam,(lerp(4.6,3.4,t),lerp(-6.6,-6.0,t),lerp(.75,.95,t)),(lerp(-.3,.2,t),1.4,1.55))
        else: look(cam,(lerp(9.3,8.5,t),lerp(-3.3,-2.9,t),lerp(1.05,1.25,t)),(0,lerp(.35,.55,t),lerp(1.45,1.35,t)),lerp(-1,1,t))
    return u,[]
@scene('phalanx',36,14)
def _(asp):
    sd=(.55,.9,.22); sky(sd,(.95,.62,.36),(.17,.22,.36),suncol=(1,.75,.45),disc=.9991,glow=16,gstr=.9,dstr=22,power=.45); sun(-Vector(sd),7,.8,(1,.76,.5)); area((-6,-5,5),900,5,(1,.85,.7)); terrain(120,220,lambda X,Y:.06*fbm(X,Y,3,5,.5)+9*np.clip(np.abs(X)/60-.28,0,1)**.8*(1+.5*fbm(X,Y,6,6,.08))*(Y>12),noise_mat('gnd',(.16,.115,.07),(.30,.23,.15),1.6,.97,0,.7,9),cy=40)
    k=skins(); bz=noise_mat('bronze',(.50,.27,.085),(.68,.42,.16),5,.30,1,.06); red=noise_mat('red',(.26,.018,.014),(.38,.035,.02),10,.85,0,.2); wood=mat('ash',(.22,.13,.06),.7); iron=mat('iron',(.35,.35,.36),.35,1); dark=mat('drk',(.004,.004,.004),.9); hs=mat('horse',(.30,.02,.015),.9); mo=['20_06','20_07','21_06','21_07']
    aim=dict(LeftArm=(.42,-.84,.34),LeftForeArm=(-.88,.10,.42),LeftHand=(-.95,.05,.25),RightArm=(-.72,.12,.35),RightForeArm=(.12,.90,.42)); K=[]
    def helmet():
        o=lathe('helm',[(.118,-.13),(.128,-.05),(.130,.03),(.118,.10),(.083,.155),(.035,.18),(0,.185)],bz,28,.92,1.14); v=box((0,-.128,-.045),(.028,.06,.17),dark); e=[box((s*.047,-.138,.012),(.058,.03,.026),dark) for s in(1,-1)]; c=[]
        for q in range(15): a=math.radians(-62+q*13); c.append(box((0,-.165*math.sin(-a)*1.02 if 0 else .17*math.sin(a),.03+.185*math.cos(a)),(.026,.05,.115),hs,rot=(-math.degrees(a),0,0)))
        for x in [v]+e+c: x.parent=o
        return o
    def shield(q):   # individual blazons (no uniform lambda: not attested as early as 480 BCE)
        o=lathe('aspis',[(0,.12),(.18,.112),(.32,.085),(.405,.045),(.415,.02),(.455,.012),(.455,0),(0,0)],bz,40)
        c=[None,(.30,.02,.015),(.025,.03,.055),(.62,.56,.45)][q]; d=[(.24,.02,.015),(.78,.70,.52),(.78,.70,.52),(.28,.02,.015)][q]
        if c: f=lathe('face',[(0,.124),(.18,.116),(.32,.089),(.375,.064)],mat('paint',c,.5),40); f.parent=o
        dm=mat('dev',d,.6)
        if q==0: x=lathe('ring',[(.30,.094),(.33,.087),(.345,.082),(.33,.094),(.30,.101)],dm,40); x.parent=o
        if q==1: x=lathe('ring',[(.20,.115),(.25,.108),(.25,.112),(.20,.119)],dm,40); x.parent=o; y=lathe('boss',[(0,.135),(.07,.128),(.08,.12)],dm,24); y.parent=o
        if q==2:   # eight-ray star
            for j in range(8): b=mesh_obj('ray',[(-.03,.0,.131),(.03,.0,.131),(-.026,.18,.123),(.026,.18,.123),(0,.32,.096)],[(0,1,3,2),(2,3,4)],dm,False); b.rotation_euler=(0,0,j*math.pi/4); b.parent=o
        if q==3:   # whirl of three crescents
            for j in range(3):
                V=[];F=[]
                for h in range(9): a=h/8*2.0; w=.045*math.sin(math.pi*(h+.6)/9.4); R0=.05+.27*h/8; V+=[((R0-w)*math.cos(a),(R0-w)*math.sin(a),.127-.10*(R0/.455)**2.3),((R0+w)*math.cos(a),(R0+w)*math.sin(a),.127-.10*(R0/.455)**2.3)]
                F=[(2*h,2*h+1,2*h+3,2*h+2) for h in range(8)]; b=mesh_obj('wh',V,F,dm,False); b.rotation_euler=(0,0,j*2.094); b.parent=o
        return o
    for q in range(4):
        p=Person(mo[q],k['gr'],[('helper-tights',.55,.835,G.TORSO,.02,0,bz),('helper-skirt',.42,.60,None,.02,.045,red),('helper-tights',.055,.27,G.LEGS,.013,0,bz)],start=20,aim=aim,race=(0,.1,.9),gender='male',muscle=.9,weight=.5)
        p.attach(helmet(),'Head',T(0,-.012,.095)); p.attach(shield(q),'Spine1',T(-.12,.37,-.10,-90,0,7),True); p.attach(rod('dory',2.35,.013,wood,.24,iron),'RightHand',T(0,.30,.02,-96,0,4),True); K.append(p)
    # ranks: instance the four animated men
    I=[]; r=RS(2)
    for row in range(5):
        for c in range(-6,7):
            q=(c*3+row*5)%4; e=bpy.data.objects.new('i',None); bpy.context.collection.objects.link(e); L=[]
            I.append((q,c*.86+(row%2)*.2+r.uniform(-.05,.05),row*1.15+r.uniform(-.06,.06),e))
    col=[]
    for q,p in enumerate(K):
        cc=bpy.data.collections.new(f'man{q}'); 
        def mv(o):
            for c0 in list(o.users_collection): c0.objects.unlink(o)
            cc.objects.link(o); [mv(ch) for ch in o.children]
        mv(p.root); col.append(cc)
    for q,x,y,e in I: e.instance_type='COLLECTION'; e.instance_collection=col[q]
    for q in range(8): puff((-7+q*2,2.2+q%3*2,.6),(6,2.2),(.80,.62,.42),.34,q,1.7,.10)
    cam=camera(40 if asp>1 else 28); cam.data.dof.use_dof=True; cam.data.dof.aperture_fstop=3.2
    def u(t,i):
        s=i/30
        for p in K: p.update(s); p.place(0,0,0,180)
        for q,x,y,e in I: c=K[q].v[K[q].bi].mean(0); e.location=(x+c[0],y+c[1]-.95*s,0)
        cam.data.dof.focus_distance=4.4; look(cam,(lerp(-1.5,.35,ease(t)),lerp(-4.6,-3.9,t),lerp(.85,1.15,t)),(lerp(-.45,.1,t),1.0,1.18),lerp(-2,1,t))
    return u,[]
if __name__=='__main__': run(sys.argv[1:])
