import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from world import *; from scenes_a import skins,hair
G=Garment
def fly(root,p,h=0,pitch=0,bank=0): root.location=p; root.rotation_euler=Euler((math.radians(pitch),math.radians(bank),math.radians(h)),'YXZ' if 0 else 'XYZ')
def spin(P,i,rate=1.37): 
    for k,p in enumerate(P): p.rotation_euler=(k*.7+i*rate,0,0)
def khaki_man(mo,st,k,aim,lean=8,rifle=True,seed=0,helmet='brodie',cloth=None,sp=1,kit=True):
    kh=cloth or noise_mat('khaki',(.105,.082,.045),(.17,.138,.08),12,.95,0,.35); pt=cloth if (cloth and not kit) else noise_mat('putt',(.10,.085,.05),(.17,.14,.09),22,.95,0,.5); bt=mat('boot',(.03,.018,.01),.6); wb=mat('web',(.17,.145,.09),.9)
    p=Person(mo,k['gr'],[('helper-tights',.50,.865,G.TORSO+G.ARMS,.020,0,kh),('helper-tights',.24,.56,G.TORSO+G.LEGS,.028,0,kh),('helper-skirt',.42,.60,None,.022,.03,kh),('helper-tights',.075,.27,G.LEGS,.016,0,pt),('body',-.01,.075,['LeftFoot','RightFoot','LeftToeBase','RightToeBase','LeftLeg','RightLeg'],.014,0,bt)],start=st,speed=sp,aim=aim,lean=lean,hair=None,race=(0,0,1),gender='male',muscle=.55,weight=.42)
    if helmet=='brodie': m=mat('steel',(.075,.07,.045),.6,.3); h=lathe('brodie',[(.150,-.014),(.146,-.004),(.120,.014),(.112,.048),(.088,.083),(.045,.102),(0,.106)],m,30,1,1.12); p.attach(h,'Head',T(0,-.008,.128,4,0,0))
    if helmet=='cap': h=lathe('cap',[(.112,-.018),(.120,-.004),(.142,.018),(.136,.046),(.080,.066),(0,.070)],cloth or kh,30,1,1.14); vz=box((0,-.158,-.012),(.17,.085,.012),cloth or kh,rot=(-14,0,0),bevel=.004); vz.parent=h; p.attach(h,'Head',T(0,.004,.118,-4,0,0))
    if helmet=='ssh': m=mat('steel',(.045,.055,.035),.55,.3); h=lathe('ssh40',[(.142,-.035),(.138,-.01),(.130,.04),(.105,.095),(.06,.125),(0,.133)],m,30,1,1.16); p.attach(h,'Head',T(0,-.01,.13,6,0,0))
    if kit: b=box((0,0,0),(.30,.13,.30),wb,bevel=.03); p.attach(b,'Spine1',T(0,-.20,.02),True)
    if rifle:
        w=mat('stock',(.09,.045,.02),.5); st_=mat('gun',(.06,.06,.065),.35,.9); r=bpy.data.objects.new('rifle',None); bpy.context.collection.objects.link(r)
        for o in(box((0,-.36,-.045),(.042,.32,.10),w,rot=(8,0,0),bevel=.012),box((0,.02,0),(.045,.52,.05),w,bevel=.012),cyl((0,-.1,.022),(0,.72,.022),.010,st_,8),box((0,-.08,.02),(.03,.20,.035),st_),cyl((0,.70,.006),(0,1.13,.012),.007,st_,6,.001)): o.parent=r
        r.parent=p.root; p.attach(r,'RightHand',T(-.17,.20,.02,16,0,34),True)
    return p
AIMR=dict(LeftArm=(.32,-.72,.62),LeftForeArm=(-.42,.34,.84),RightArm=(-.42,-.88,.10),RightForeArm=(.52,.12,.85))
def battlefield(seed=1,snow=False,z=0):
    c=((.62,.64,.68),(.80,.82,.86)) if snow else ((.030,.022,.014),(.075,.056,.036)); m=noise_mat('mud',c[0],c[1],1.4,.6 if not snow else .95,0,.9,9); r=RS(seed); H=[(r.uniform(-26,26),r.uniform(-1,46),r.uniform(1.2,3.6)) for _ in range(34)]
    def f(X,Y):
        Z=.16*fbm(X,Y,seed,6,.32)+.05*fbm(X,Y,seed+3,4,1.7)
        for x,y,R in H:
            if abs(x)<2.2 and y<7: continue
            d=np.hypot(X-x,Y-y)/R; Z+=np.where(d<1,-.42*R*(1-d*d)*.5,0)+.16*R*.5*np.exp(-((d-1.12)/.2)**2)
        return Z+z
    t=terrain(84,330,f,m,cy=26); return t,f
def wire(x0,x1,y,f,n=7,seed=0):
    r=RS(seed); w=mat('wire',(.05,.045,.04),.6,.7); pw=mat('post',(.05,.035,.022),.95); P=[]
    for i in range(n): x=lerp(x0,x1,i/(n-1)); z=float(f(np.array([x]),np.array([y]))[0]); a=Vector((x,y,z-.1)); b=a+Vector((r.uniform(-.2,.2),r.uniform(-.15,.15),r.uniform(.85,1.15))); cyl(a,b,.035,pw,7); P.append((a,b))
    for (a,b),(c,d) in zip(P,P[1:]):
        for k in(.35,.62,.92):
            p=a.lerp(b,k); q=c.lerp(d,k+r.uniform(-.12,.08)); L=[p.lerp(q,s/7)-Vector((0,0,.12*math.sin(math.pi*s/7)*r.uniform(.5,1.5))) for s in range(8)]
            for s,e in zip(L,L[1:]): cyl(s,e,.008,w,4)
def deadtree(x,y,h,f,seed=0):
    r=RS(seed); m=mat('tree',(.022,.017,.013),.95); z=float(f(np.array([x]),np.array([y]))[0]); a=Vector((x,y,z-.2)); L=Vector((r.uniform(-.1,.1)*h,0,h)); cyl(a,a+L,h*.035,m,9,h*.016)
    for k in range(6): s=a+L*r.uniform(.4,.98); e=s+Vector((r.uniform(-1,1),r.uniform(-.4,.4),r.uniform(.15,.8)))*h*.22; cyl(s,e,h*.010,m,6,h*.003)
@scene('trench',24,14)
def _(asp):
    sd=(.25,1,.10); sky(sd,(.72,.55,.38),(.22,.24,.28),suncol=(1,.72,.42),disc=2,glow=7,gstr=.75,power=.5); sun(-Vector(sd),4.2,3,(1,.74,.48)); area((-4,-4,4),160,4,(.65,.75,1)); g,f=battlefield(1); wire(-9,-2.6,4.4,f,6,1); wire(3.4,10,6.0,f,6,2); [deadtree(x,y,h,f,i) for i,(x,y,h) in enumerate([(-9,17,5),(8,20,6),(-3.4,30,6),(15,33,7),(-17,28,7)])]
    k=skins(); M=[('09_01',4),('141_01',22),('127_06',12),('09_05',6),('35_17',20),('16_35',10)]; P=[khaki_man(m,s,k,AIMR,lean=10,seed=i,sp=.85) for i,(m,s) in enumerate(M)]; X=[-.55,1.15,-2.3,2.7,.35,-4.1]; Y=[5.4,7.0,7.8,8.6,10.6,10.2]
    PU=[puff((x,y,1.6),(s,s*.55),(.42,.36,.30),d,i,1.5,.12) for i,(x,y,s,d) in enumerate([(-8,14,14,.75),(6,17,16,.8),(-1,24,20,.8),(13,26,18,.8),(-15,24,18,.8),(2.6,11.5,7,.42)])]
    ex=puff((-5.2,19,2.2),(7,7),(1,.55,.20),1.3,31,2.0,7); db=RS(6); dm=mat('deb',(.02,.015,.01),.95); D=[]
    for q in range(40): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=db.uniform(.03,.11)); o=bpy.context.object; o.data.materials.append(dm); D.append((o,db.uniform(-3,3),db.uniform(-1,1),db.uniform(4,9)))
    L=bpy.data.objects.new('L',bpy.data.lights.new('L','POINT')); bpy.context.collection.objects.link(L); L.data.color=(1,.6,.28); L.data.shadow_soft_size=1; L.location=(-5.2,17.5,2.5); cam=camera(38 if asp>1 else 27)
    def u(t,i):
        s=i/30
        for p,x,y in zip(P,X,Y): p.update(s); c=p.v[p.bi].mean(0); p.place(x+c[0],y+c[1]-3.6*s,float(f(np.array([x]),np.array([y-3.6*s]))[0]),180)
        e=max(0,(i-6)/18); ex.scale=(1.5+7*min(1,e*1.6)**.5,1,1.5+7*min(1,e*1.6)**.5); L.data.energy=9000*math.exp(-e*5)*(i>=6)
        for o,vx,vy,vz in D: q=max(0,s-.2); o.location=(-5.2+vx*q*1.6,19+vy*q,.3+vz*q-4.9*q*q)
        j=math.sin(i*2.1)*.012; look(cam,(lerp(.2,-.15,t)+j,lerp(-.4,-.9,t),.62+j),(lerp(.15,-.1,t),6,1.20),j*60)
    return u,[]
@scene('mark1',24,14)
def _(asp):
    sd=(-.6,1,.14); sky(sd,(.66,.55,.42),(.24,.27,.32),suncol=(1,.75,.48),disc=2,glow=8,gstr=.6,power=.5); sun(-Vector(sd),4.6,2,(1,.76,.52)); area((5,-6,5),1500,5,(.92,.90,.88)); area((-6,-4,3),500,4,(1,.8,.6)); g,f=battlefield(4); wire(-8,-1.8,2.4,f,6,3); wire(2.4,9,3.2,f,6,5); [deadtree(x,y,h,f,i+9) for i,(x,y,h) in enumerate([(-9,20,6),(10,24,6),(16,17,5)])]
    r,_p=mark1(); k=skins(); P=[khaki_man(m,s,k,AIMR,lean=9,seed=i,sp=.6) for i,(m,s) in enumerate([('07_01',10),('08_02',10),('35_01',10),('07_02',20)])]; X=[3.0,-2.9,4.4,-4.3]; Y=[9.5,11.2,12.5,9.0]
    for i,(x,y,s,d) in enumerate([(-9,15,14,.8),(7,18,16,.8),(0,26,22,.85),(14,28,18,.8),(-3,13,7,.5)]): puff((x,y,1.7),(s,s*.55),(.45,.39,.32),d,i+4,1.5,.10)
    cam=camera(47 if asp>1 else 30)
    def u(t,i):
        s=i/30; y=7.6-1.5*s; z=float(f(np.array([0.]),np.array([y]))[0]); r.location=(1.5-.9*s,y-4,z+.05); r.rotation_euler=(math.radians(lerp(-5,1.5,t)),0,math.radians(180-(38 if asp>1 else 25))); 
        for p,x,yy in zip(P,X,Y): p.update(s); c=p.v[p.bi].mean(0); p.place(x+c[0],yy+c[1]-1.1*s,float(f(np.array([x]),np.array([yy-1.1*s]))[0]),180)
        j=math.sin(i*2.6)*.01; look(cam,(lerp(-1.6,-1.0,t),lerp(-5.6,-5.9,t),.60+j),(lerp(1.0,.7,t),2.4,1.45),j*50)
    return u,[r]
def airsky(sd,hor=(.95,.72,.52),zen=(.10,.20,.42),e=6,col=(1,.84,.66),z=-26,amp=9,seed=3,cy=170): sky(sd,hor,zen,suncol=col,disc=.9993,glow=26,gstr=.9,dstr=40,power=.5); sun(-Vector(sd),e,.6,col); cloudsea(z,760,520,(.95,.94,.95),seed,amp,.013,cy)
@scene('dogfight',42,12)
def _(asp):
    sky((.55,1,.26),(.50,.46,.46),(.16,.20,.28),suncol=(1,.80,.58),disc=2,glow=10,gstr=.4,power=.5); sun((-.55,-.6,-.45),5.5,.8,(1,.84,.66)); area((-5,-8,-3),500,6,(.6,.7,.9)); backdrop('media/sky_moody.jpg',300,560,0,1.0,crop=(0,.05,1,.80)) if asp>1 else backdrop('media/sky_moody.jpg',300,680,-20,1.0); a,Pa=camel(); b,Pb=dr1(); W=[puff((x,y,z),(s,s*.5),(1,.97,.95),.55,i,1.4,.35) for i,(x,y,z,s) in enumerate([(-9,16,3,14),(10,24,-3,18),(-4,40,5,26),(6,9,-5,9)])]; cam=camera(35 if asp>1 else 25)
    def u(t,i):
        s=i/30; spin(Pa+Pb,i)
        a.location=(lerp(1.7,-3.4,t),lerp(4.2,3.0,t),lerp(-.6,1.0,t)); a.rotation_euler=(math.radians(6),math.radians(lerp(-18,-52,ease(t))),math.radians(lerp(152,128,t)))
        b.location=(lerp(6.8,1.2,t),lerp(14,8.2,t),lerp(2.4,1.0,t)); b.rotation_euler=(math.radians(-3),math.radians(lerp(16,-34,ease(t))),math.radians(lerp(146,136,t)))
        look(cam,(lerp(-.4,.2,t),-7,lerp(-.6,-.2,t)),(lerp(1.3,-.6,t),4,lerp(.2,.55,t)),lerp(-6,9,t))
    return u,[a,b]+Pa+Pb
@scene('britain',60,12)
def _(asp):
    sky((-.7,.8,.40),(.45,.52,.62),(.10,.22,.46),suncol=(1,.93,.82),disc=2,glow=8,gstr=.3,power=.5); sun((.6,-.35,-.62),6.5,.6,(1,.94,.84)); area((-8,-14,-4),900,8,(.7,.8,1)); backdrop('media/sky_cumulus.jpg',420,760,-40,1.05,crop=(0,.06,1,.94)) if asp>1 else backdrop('media/sky_cumulus.jpg',420,900,-105,1.05); R=RS(4); H=[]; S_=[]
    r0,P0=he111(); s0,Q0=spitfire()
    def dup(root):
        mp={}
        for o in [root]+list(root.children_recursive): n=o.copy(); bpy.context.collection.objects.link(n); mp[o]=n
        for o,n in mp.items(): n.parent=mp.get(o.parent) if o.parent in mp else None
        return mp[root],[mp[p] for p in (P0 if root is r0 else Q0)]
    HF=[(0,0,0),(-15,-13,-2.5),(15,-13,-2),(-30,-26,1),(30,-26,-1),(0,-30,3),(-16,-44,1),(16,-44,3),(46,-40,2),(-46,-40,-3)] if asp>1 else [(-3,0,-3),(-15,-13,3),(9,-13,5),(-24,-26,10),(19,-26,-6),(-2,-30,14),(-13,-44,-8),(10,-44,20),(27,-40,13),(-30,-40,1)]      # portrait: the formation is stepped up in height
    for q,h in enumerate(HF): H.append(((r0,P0) if q==0 else dup(r0))+(h,))
    for q in range(3): S_.append((s0,Q0) if q==0 else dup(s0))
    cam=camera(35 if asp>1 else 24); V=[puff((x,y,z),(s,s*.45),(1,1,1),.5,i,1.4,.4) for i,(x,y,z,s) in enumerate([(-20,40,8,40),(30,70,-10,60),(5,22,-9,18)])]
    def u(t,i):
        s=i/30
        for r,P,(x,y,z) in H: spin(P,i); r.location=(x+16-6*s,62+y*-1-9*s,z-3+.2*math.sin(s*3+x)); r.rotation_euler=(0,math.radians(1.5*math.sin(s*2+y)),math.radians(180-14))
        for q,(r,P) in enumerate(S_):
            spin(P,i,1.9); d=q*.42; v=s-d*.55; r.location=(lerp(-11,16,v/2.0)+(0,13,-9)[q],lerp(4,52,max(-.2,v)/2.0)+(0,9,14)[q],lerp(6.2,-1.0,max(-.2,v)/2.0)+(0,3.6,6.0)[q]) if asp>1 else (lerp(-8.5,9,v/2.0)+(0,8,-5)[q],lerp(4,52,max(-.2,v)/2.0)+(0,9,14)[q],lerp(7.2,1.0,max(-.2,v)/2.0)+(0,6.0,9.5)[q]); r.rotation_euler=(math.radians(-10),math.radians(lerp(-46,-14,min(1,max(0,v/1.6)))),math.radians(-29))
        look(cam,(lerp(-5.5,-2.5,ease(t)),-9.5,lerp(3.0,2.0,t)),(lerp(-1.5,8.5,ease(t)),30,lerp(1.4,-1.2,t)),lerp(-7,5,t)) if asp>1 else look(cam,(lerp(-4.5,-2.0,ease(t)),-9.5,lerp(3.0,2.0,t)),(lerp(-1.0,3.6,ease(t)),30,lerp(3.4,2.4,t)),lerp(-7,5,t))
    return u,[r for r,_q,_z in H]+[r for r,_q in S_]+[p for _r,P,_z in H for p in P]+[p for _r,P in S_ for p in P]
@scene('zeros',24,12)
def _(asp):
    sd=(.35,1,.14); sky(sd,(1.0,.62,.36),(.16,.24,.42),suncol=(1,.78,.5),disc=.9992,glow=20,gstr=1.0,dstr=36,power=.45); sun(-Vector(sd),5.5,.8,(1,.78,.54)); area((-6,-14,3),700,8,(.8,.88,1)); w=mat('sea',(.010,.028,.040),.16); b=w.node_tree.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value=.5; terrain(900,480,lambda X,Y:-13+.35*fbm(X,Y,3,5,.09,.55)+.10*fbm(X,Y,6,4,.5),w,cy=380)
    r0,P0=zero(); A=[(r0,P0)]
    for q in range(5):
        mp={}
        for o in [r0]+list(r0.children_recursive): n=o.copy(); bpy.context.collection.objects.link(n); mp[o]=n
        for o,n in mp.items(): n.parent=mp.get(o.parent) if o.parent in mp else None
        A.append((mp[r0],[mp[p] for p in P0]))
    F=[(0,0,0),(-8.5,9,.8),(9,10,-.8),(-18,20,2),(19,21,1.5),(1,26,4)] if asp>1 else [(0,0,0),(-5.5,9,3.4),(6,11,5.4),(-9.5,20,8.6),(11,22,10.8),(1,27,12.8)]; isl=mat('isl',(.02,.028,.03),1); terrain(420,150,lambda X,Y:-16+34*np.clip(fbm(X,Y,12,6,.008)+.35-((Y-430)/90)**2,0,None),isl,cy=430)
    for i,(x,h) in enumerate([(-55,34),(-20,46),(28,30),(70,40)]): puff((x,330,h*.35-10),(h*1.0,h*1.5),(.035,.032,.035),1.3,i+3,1.8)
    cam=camera(38 if asp>1 else 26)
    def u(t,i):
        s=i/30
        for (r,P),(x,y,z) in zip(A,F): spin(P,i,1.7); r.location=(x+.4*math.sin(s*2+x),27+y-19*s,z+.25*math.sin(s*3+y)-1.0); r.rotation_euler=(math.radians(-3),math.radians(3*math.sin(s*2.5+x)+4),math.radians(180+4))
        look(cam,(lerp(-2.2,-1.4,t),-6.5,lerp(-2.2,-2.5,t)),(lerp(.6,-.2,t),16,lerp(-.6,-.1,t)),lerp(-2,3,t))
    return u,[r for r,_q in A]+[p for _r,P in A for p in P]
@scene('t34',36,14)
def _(asp):
    sd=(.8,.8,.13); sky(sd,(.70,.66,.66),(.30,.36,.46),suncol=(1,.80,.62),disc=2,glow=8,gstr=.6,power=.5); sun(-Vector(sd),4.2,2.5,(1,.80,.62)); area((-6,-5,4),420,5,(.75,.85,1)); g,f=battlefield(8,True); br=noise_mat('brick',(.045,.035,.032),(.11,.085,.075),.8,.95,0,.6); r=RS(5)
    for x,y,w,h in((-13,18,9,9),(-3,27,10,12),(9,22,8,10),(19,27,10,11),(-24,27,10,10)):   # shelled apartment shells
        nc=int(w//1.6); top=[h*(.55+.45*abs(math.sin(x*3.1+c*.9)))*(.75+.25*r.rand()) for c in range(nc+1)]
        for c in range(nc+1):
            box((x-w/2+c*1.6,y,top[c]/2),(.72,.6,top[c]),br,rot=(0,r.uniform(-1.5,1.5),0))
            if c<nc:
                hh=min(top[c],top[c+1])
                for fl in range(int(hh//2.7)+1):
                    if fl*2.7+1.0<hh: box((x-w/2+c*1.6+.8,y,fl*2.7+.45),(1.0,.55,1.05),br)
                    if fl*2.7+2.5<hh: box((x-w/2+c*1.6+.8,y,fl*2.7+2.45),(1.0,.55,.42),br)
        box((x,y+2.2,h*.22),(w*.96,.4,h*.44),mat('dk',(.006,.006,.007),1))
    for q in range(90): x,y=r.uniform(-20,20),r.uniform(6,24); box((x,y,float(f(np.array([x]),np.array([y]))[0])),(r.uniform(.2,.9),r.uniform(.2,.8),r.uniform(.1,.5)),br,rot=tuple(r.uniform(-30,30,3)))
    a,_1=t34(); b2=[]
    mp={}
    for o in [a]+list(a.children_recursive): n=o.copy(); bpy.context.collection.objects.link(n); mp[o]=n
    for o,n in mp.items(): n.parent=mp.get(o.parent) if o.parent in mp else None
    b=mp[a]; k=skins(); coat=noise_mat('coat',(.42,.42,.42),(.60,.60,.60),9,.95,0,.4); P=[khaki_man(m,s,k,AIMR,lean=11,seed=i,helmet='ssh',cloth=coat,sp=.8) for i,(m,s) in enumerate([('09_01',4),('141_01',22),('16_35',8),('35_17',20)])]; X=[2.6,-2.7,4.3,-4.4]; Y=[8.4,9.6,11,8.0]
    for i,(x,y,s_,d) in enumerate([(-10,13,14,.6),(8,15,15,.6),(0,21,20,.7),(1.5,8.5,6,.5),(-1.8,7.6,5,.5)]): puff((x,y,1.5),(s_,s_*.5),(.72,.74,.78),d,i+2,1.6,.08)
    [puff((x,34,9),(13,20),(.05,.05,.055),1.0,i+20,1.8) for i,x in enumerate((-16,5,22))]; sm=mat('flk',(.8,.82,.86),1,emit=(.6,.62,.68),estr=.3); FK=[]
    for q in range(170): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r.uniform(.008,.02)); o=bpy.context.object; o.data.materials.append(sm); FK.append((o,r.uniform(-6,6),r.uniform(-3,14),r.uniform(0,6),r.uniform(.6,1.4)))
    cam=camera(34 if asp>1 else 25)
    def u(t,i):
        s=i/30
        for o,x0,y0,dl in((a,.1,7.6,3.0),(b,6.4,15.5,3.0)): y=y0-dl*s; o.location=(x0-.2*s,y-2.6,float(f(np.array([x0]),np.array([y-2]))[0])+.02); o.rotation_euler=(math.radians(1.6*math.sin(s*7+x0)),math.radians(1.1*math.sin(s*5)),math.radians(180-9))
        for p,x,y in zip(P,X,Y): p.update(s); c=p.v[p.bi].mean(0); p.place(x+c[0],y+c[1]-3.0*s,float(f(np.array([x]),np.array([y-3*s]))[0]),180)
        for o,x,y,z,v in FK: o.location=(x-1.6*s*v,y,(z-1.5*s*v)%6)
        j=math.sin(i*2.6)*.012; look(cam,(lerp(-2.7,-1.7,t),lerp(-5.0,-5.3,t),.55+j),(lerp(.3,.1,t),2.6,1.2),j*50)
    return u,[a,b]
@scene('b29',24,12)
def _(asp):
    sky((.75,.7,.22),(.50,.52,.58),(.12,.20,.36),suncol=(1,.86,.70),disc=2,glow=8,gstr=.4,power=.5); sun((-.55,-.62,-.42),6.2,.6,(1,.88,.74)); area((-14,-20,-8),2600,12,(.65,.75,1)); backdrop('media/sky_tower.jpg',420,760,10,1.0) if asp>1 else backdrop('media/sky_tower.jpg',420,860,2,1.0); r,P=b29(); cam=camera(40 if asp>1 else 26)
    def u(t,i): spin(P,i,1.1); r.location=(lerp(3,-1,t),34-3*t,lerp(1.4,0,t)); r.rotation_euler=(math.radians(1),math.radians(lerp(-5,-1,t)),math.radians(180-34)); look(cam,(lerp(-11,-7,t),-22,lerp(-6,-4,t)),((lerp(1.0,.4,t) if asp>1 else lerp(3.7,2.9,t)),30,.6),lerp(-3,1,t))
    return u,[r]+P
@scene('x1',36,14)
def _(asp):
    sky((.6,.8,.42),(.30,.42,.66),(.02,.06,.22),suncol=(1,.95,.88),disc=2,glow=8,gstr=.3,power=.5); sun((-.45,.55,-.62),7,.5,(1,.95,.88)); backdrop('media/sky_deep.jpeg',300,620,20,1.15) if asp>1 else backdrop('media/sky_deep.jpeg',300,930,14,1.15); p,o=load(SI+'x1_full.glb',9.4); R=bpy.data.objects.new('x',None); bpy.context.collection.objects.link(R); p.parent=R; p.rotation_euler=(0,0,0); area((-7,-9,5),1500,5,(1,.97,.92))
    # four-chamber rocket: soft painted plume with shock diamonds on a card behind the tail
    lo,hi=bbox(o); m=bpy.data.materials.new('plume'); m.use_nodes=True; t_=m.node_tree; t_.nodes.clear(); out=nd(t_,'OutputMaterial'); tr=nd(t_,'BsdfTransparent'); em=nd(t_,'Emission'); em.inputs[1].default_value=3.2; im=nd(t_,'TexImage'); im.image=bpy.data.images.load(os.path.abspath('media/plume.png')); im.extension='CLIP'; mx=nd(t_,'MixShader'); t_.links.new(im.outputs[0],em.inputs[0]); t_.links.new(im.outputs[1],mx.inputs[0]); t_.links.new(tr.outputs[0],mx.inputs[1]); t_.links.new(em.outputs[0],mx.inputs[2]); t_.links.new(mx.outputs[0],out.inputs[0])
    d=mesh_obj('plume',[(0,0,-.29),(0,-4.4,-.29),(0,-4.4,.29),(0,0,.29)],[(0,1,2,3)],m,False); uv=d.data.uv_layers.new(name='uv'); [setattr(uv.data[i],'uv',c) for i,c in enumerate(((0,0),(1,0),(1,1),(0,1)))]; d.parent=R; d.location=(0,lo.y+.11,-.70); d.visible_shadow=False
    cam=camera(42 if asp>1 else 27)
    def u(t,i):
        b=math.exp(-((i-15)/4.0)**2)
        d.scale=(1,1+.05*math.sin(i*3.1),1+.07*math.sin(i*2.3+1))
        R.location=(lerp(-2.6,1.8,t),lerp(9,6.5,t),lerp(-.2,.35,t)); R.rotation_euler=(math.radians(2),math.radians(lerp(-14,-4,t)),math.radians(-62)); j=.07*b*math.sin(i*3.1); look(cam,(lerp(1.4,-.4,t)+j,-7.2,lerp(.8,.1,t)+j),(lerp(-1.0,.9,t),6,.1),lerp(-5,4,t))
    return u,[R]
@scene('hueys',36,12)
def _(asp):
    sd=(.10,1,.075); sky(sd,(1.15,.36,.07),(.22,.075,.09),suncol=(1,.55,.20),disc=.99885,glow=30,gstr=1.3,dstr=20,power=.38); sun(-Vector(sd),5,1.4,(1,.55,.28)); area((-7,-9,2),420,6,(1,.55,.35)); blk=mat('jungle',(.010,.012,.007),1); terrain(560,300,lambda X,Y:-15+5*np.clip(fbm(X,Y,4,6,.02),-.2,None)+1.3*fbm(X,Y,7,4,.35,.5,True)+16*np.clip((Y-230)/200,0,1)*(1+fbm(X,Y,9,4,.012)),blk,cy=260)
    r0,P0=huey(); A=[(r0,P0)]
    for q in range(6):
        mp={}
        for o in [r0]+list(r0.children_recursive): n=o.copy(); bpy.context.collection.objects.link(n); mp[o]=n
        for o,n in mp.items(): n.parent=mp.get(o.parent) if o.parent in mp else None
        A.append((mp[r0],[mp[p] for p in P0]))
    F=[(-1.5,0,0),(12,11,1.8),(-15,14,2.6),(3,27,4.6),(24,31,4.0),(-27,34,5.4),(12,48,7.5)] if asp>1 else [(-.8,0,0),(6.8,12,4.4),(-7.6,15,6.6),(2.0,27,11.6),(13.5,33,9.6),(-13,35,14.5),(5.5,48,20)]; [puff((x,y,-5),(60,11),(1,.45,.2),.32,i,1.2,.3) for i,(x,y) in enumerate(((-30,120),(35,160),(0,210)))]; cam=camera(40 if asp>1 else 27)
    def u(t,i):
        s=i/30
        for q,((r,P),(x,y,z)) in enumerate(zip(A,F)): P[0].rotation_euler=(0,0,i*1.13+q); r.location=(x+.5*math.sin(s*1.7+q),33+y-8.5*s,z-1+.35*math.sin(s*2.2+q*1.3)); r.rotation_euler=(math.radians(-7),math.radians(3*math.sin(s*1.5+q)),math.radians(180+(8 if x>0 else -6)))
        look(cam,(lerp(-3,-1.2,t),-6,lerp(-3.2,-2.8,t)),(lerp(.4,-.4,t),20,lerp(1.2,1.6,t)),lerp(2,-2,t))
    return u,[r for r,_q in A]+[P[0] for _r,P in A]
@scene('flyer',24,14)
def _(asp):
    sd=(-.8,.7,.30); sky(sd,(.44,.40,.38),(.09,.15,.25),suncol=(1,.80,.58),disc=2,glow=9,gstr=.45,power=.5); sun(-Vector(sd),4.2,1,(1,.84,.64)); sand=noise_mat('sand',(.22,.17,.115),(.33,.265,.185),1.2,.97,0,.5,9); terrain(300,300,lambda X,Y:.06*fbm(X,Y,3,5,.5)+6*np.clip(fbm(X,Y,5,4,.022),0,None)*(Y>34),sand,cy=110); w=mat('sea',(.05,.09,.11),.25); bpy.ops.mesh.primitive_plane_add(size=1200,location=(0,860,.4)); bpy.context.object.data.materials.append(w)
    p,o=load(SI+'wright_full.glb',12.3); R=bpy.data.objects.new('f',None); bpy.context.collection.objects.link(R); PR=[]
    # the scan is one shell: lift the two 8.5 ft propellers out of it so they can turn (they were chain-driven in opposite directions)
    fil=[x for x in o if 'Filler' in x.name][0]; me=fil.data; n=len(me.vertices); v=np.empty(n*3); me.vertices.foreach_get('co',v); M=np.array(fil.matrix_world); v=v.reshape(-1,3)@M[:3,:3].T+M[:3,3]
    for (x0,x1,y0,y1,z0,z1),sg in(((1.505,1.745,1.415,1.535,-1.19,1.40),1),((-1.675,-1.425,1.385,1.515,-1.21,1.38),-1)):
        ins=((v>=(x0,y0,z0))&(v<=(x1,y1,z1))).all(1); fc=[q for q in me.polygons if all(ins[i] for i in q.vertices)]; ids=sorted({i for q in fc for i in q.vertices}); mp={a:k for k,a in enumerate(ids)}; hub=np.array([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2]); g=mesh_obj('prop',v[ids]-hub,[[mp[i] for i in q.vertices] for q in fc],mat('spruce',(.62,.60,.56),.5)); g.parent=R; g.location=hub; PR.append((g,sg)); [setattr(q,'select',True) for q in fc]
    import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.select],context='FACES_ONLY') if any(f.select for f in bm.faces) else None; bm.to_mesh(me); bm.free()
    p.parent=R; area((-7,-9,5),1700,5,(1,.93,.82)); rail=box((0,0,.10),(.12,18,.12),mat('rail',(.16,.11,.06),.9)); cam=camera(34 if asp>1 else 23); k=skins(); suit=noise_mat('suit',(.018,.018,.022),(.035,.035,.042),12,.95,0,.2)
    W=khaki_man('09_05',6,k,None,lean=3,rifle=False,helmet='cap',kit=False,cloth=suit,sp=.8)   # Wilbur ran alongside the right wingtip
    # Orville lay prone on the lower wing, left of the engine, head up, hands on the elevator lever
    st=dict(LeftUpLeg=(.05,-1,.02),RightUpLeg=(-.05,-1,.02),LeftLeg=(.02,-1,-.02),RightLeg=(-.02,-1,-.02),LeftFoot=(.05,-.9,.35),RightFoot=(-.05,-.9,.35),LeftArm=(.42,.62,.60),RightArm=(-.42,.62,.60),LeftForeArm=(-.12,.90,.30),RightForeArm=(.12,.90,.30),Neck=(0,.90,-.35),Neck1=(0,.80,-.60),Head=(0,.62,-.78))
    O=khaki_man('07_01',4,k,st,lean=0,rifle=False,helmet='cap',kit=False,cloth=suit); O.update(0); c=O.v[O.bi].mean(0); O.root.parent=R; O.root.matrix_local=Matrix(((-1,0,0,.36+c[0]),(0,0,-1,1.02),(0,-1,0,-.645+c[1]),(0,0,0,1)))
    def u(t,i):
        s=i/30; y=9.5-3.0*s; R.location=(.3,y,lerp(1.75,2.5,ease(t))); R.rotation_euler=(math.radians(lerp(3,7,t)),math.radians(lerp(3.5,-2.5,t)),math.radians(FL_YAW)); rail.location=(.3,14,.12)
        for g,sg in PR: g.rotation_euler=(0,sg*s*math.radians(360*5.8),0)
        W.update(s); c=W.v[W.bi].mean(0); W.place(-6.9+c[0],y+.35+c[1],0,180); look(cam,(lerp(-8.4,-7.2,t),lerp(-6.4,-7.2,t),lerp(4.4,3.7,t)),(lerp(-1.25,-.85,t),6.6,lerp(1.5,2.0,t)),lerp(-3,1,t)) if asp>1 else look(cam,(lerp(-13.2,-12.0,t),lerp(-4.6,-5.6,t),lerp(4.0,3.3,t)),(lerp(-2.4,-2.1,t),lerp(7.6,6.4,t),lerp(1.7,2.1,t)),lerp(-3,1,t))
    return u,[R]
FL_YAW=0; NOSE=1
if __name__=='__main__': run(sys.argv[1:])
