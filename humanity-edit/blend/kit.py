"""Vehicles modelled from published dimensions (metres). Aircraft: nose at +x -> we build nose toward +y after wrap(); z up."""
from people import *
def ring(hw,hh,zc,n=24,e=2.0):
    a=np.linspace(0,2*np.pi,n,endpoint=False); c,s=np.cos(a),np.sin(a); return np.stack([np.sign(c)*abs(c)**(2/e)*hw,np.sign(s)*abs(s)**(2/e)*hh+zc],1)
def loft(sec,m,n=24,name='loft',y0=0,cap=True):
    """sec: (x, halfwidth, halfheight, zcentre[, superellipse exponent]) along the fuselage"""
    V=[];
    for q in sec:
        x,hw,hh,zc=q[:4]; e=q[4] if len(q)>4 else 2.0
        for a,b in ring(hw,hh,zc,n,e): V.append((x,a+y0,b))
    F=[(k*n+i,(k+1)*n+i,(k+1)*n+(i+1)%n,k*n+(i+1)%n) for k in range(len(sec)-1) for i in range(n)]
    if cap: F+=[tuple(range(n)),tuple(range((len(sec)-1)*n,len(sec)*n))[::-1]]
    return mesh_obj(name,V,F,m)
def naca(t,n=11):
    x=(1-np.cos(np.linspace(0,np.pi,n)))/2; y=5*t*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4); return x,y
def wing(stations,m,name='wing',mirror=True,vertical=False,n=11):
    """stations: (span y, leading edge x, chord, z, thickness ratio)"""
    obs=[]
    for sg in ((1,-1) if mirror else (1,)):
        V=[]
        for y,le,c,z,t in stations:
            x,h=naca(t,n); up=[(le+a*c,sg*y,z+b*c) for a,b in zip(x,h)]; dn=[(le+a*c,sg*y,z-b*c*.8) for a,b in zip(x[-2:0:-1],h[-2:0:-1])]; V+=up+dn
        k=2*n-2; F=[(j*k+i,j*k+(i+1)%k,(j+1)*k+(i+1)%k,(j+1)*k+i) for j in range(len(stations)-1) for i in range(k)]; F+=[tuple(range((len(stations)-1)*k,len(stations)*k))]
        if vertical: V=[(x,z*0+(z-stations[0][3]),y) for x,y,z in V]
        obs.append(mesh_obj(name,V,F,m))
    return obs
def ellipse_wing(half,root,x0,qc,z0,dih,t0,t1,n=14,pw=.5):
    S=[]
    for u in np.sin(np.linspace(0,np.pi/2*.995,n)):
        c=max(.05,root*(1-u*u)**pw); S.append((u*half,x0+qc*(root-c),c,z0+math.tan(math.radians(dih))*u*half,t0+(t1-t0)*u))
    return S
def disc(r,loc,m,normal='z',n=40,name='disc'):
    a=[2*math.pi*i/n for i in range(n)]; V={'z':[(r*math.cos(t),r*math.sin(t),0) for t in a],'y':[(r*math.cos(t),0,r*math.sin(t)) for t in a],'x':[(0,r*math.cos(t),r*math.sin(t)) for t in a]}[normal]
    o=mesh_obj(name,V,[tuple(range(n))],m,False); o.location=loc; return o
def roundel(x,y,z,rad,cols,tilt=0,normal='z',up=1):
    o=[]
    for i,(r,c) in enumerate(cols):
        d=disc(rad*r,(x,y,z+(up*.004*(i+1) if normal=='z' else 0)),flat(c),normal); 
        if normal=='y': d.location.y+=up*.004*(i+1)
        d.rotation_euler=(math.radians(tilt),0,0) if normal=='z' else (0,0,0); o.append(d)
    return o
_f={}
def flat(c,rough=.6,metal=0):
    k=(tuple(c),rough,metal)
    try:
        if k in _f and _f[k].name in bpy.data.materials: return _f[k]
    except ReferenceError: pass
    _f[k]=mat('flat',c,rough,metal); return _f[k]
def box(c,s,m,name='box',rot=(0,0,0),bevel=0):
    x,y,z=[v/2 for v in s]; V=[(a*x,b*y,d*z) for a in(-1,1) for b in(-1,1) for d in(-1,1)]; o=mesh_obj(name,V,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,False); o.location=c; o.rotation_euler=[math.radians(a) for a in rot]
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2
    return o
def cyl(a,b,r,m,n=10,r2=None):
    a,b=Vector(a),Vector(b); L=(b-a).length; o=lathe('cyl',[(0,0),(r,0),(r2 if r2 is not None else r,L),(0,L)],m,n); o.location=a; o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler(); return o
def prop(x,y,z,dia,blades,m,w=.16):
    """spinning propeller: faint disc + blades on a pivot rotating about x"""
    p=bpy.data.objects.new('prop',None); bpy.context.collection.objects.link(p); p.location=(x,y,z)
    for i in range(blades):
        b=box((0,0,dia/4),(.05,w,dia/2*.98),m); q=bpy.data.objects.new('b',None); bpy.context.collection.objects.link(q); q.parent=p; q.rotation_euler=(2*math.pi*i/blades,0,0); b.parent=q; b.rotation_euler=(0,0,.35)
    return p
def camo(c1,c2,under,scale=.45):
    """two-tone disruptive camouflage on top, plain undersides"""
    m=noise_mat('camo',c1,c2,scale,.62,0,0,1.5); t=m.node_tree; r=[n for n in t.nodes if n.type=='VALTORGB'][0]; r.color_ramp.elements[0].position=.495; r.color_ramp.elements[1].position=.505
    b=t.nodes['Principled BSDF']; g=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Normal'],s.inputs[0]); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; st=t.nodes.new('ShaderNodeMath'); st.operation='GREATER_THAN'; st.inputs[1].default_value=-.25
    t.links.new(s.outputs['Z'],st.inputs[0]); t.links.new(st.outputs[0],mx.inputs['Factor']); mx.inputs[6].default_value=(*under,1); t.links.new(r.outputs['Color'],mx.inputs[7]); t.links.new(mx.outputs[2],b.inputs['Base Color']); return m
def wrap(new,name):
    """collect everything created since `before`, nose toward +y, centred"""
    p=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(p); q=bpy.data.objects.new(name+'_r',None); bpy.context.collection.objects.link(q); q.parent=p; q.rotation_euler=(0,0,-math.pi/2)
    for o in new:
        if o.parent is None: o.parent=q
    return p
class build:
    def __init__(s,name): s.n=name
    def __enter__(s): s.b=set(bpy.data.objects); s.props=[]; return s
    def __exit__(s,*a):
        s.new=[o for o in bpy.data.objects if o not in s.b]; s.root=wrap(s.new,s.n)
RED,WHITE,BLUE,YEL,BLK=(.45,.02,.02),(.8,.8,.77),(.02,.035,.16),(.75,.5,.03),(.012,.012,.013)
glass=lambda: mat('glass',(.03,.045,.05),.08,.2)
def spitfire():
    with build('spit') as B:
        g=camo((.035,.05,.022),(.13,.082,.042),(.42,.50,.42)); 
        loft([(0,.02,.02,0),(.15,.16,.16,0),(.45,.30,.31,0),(.6,.37,.40,0),(1.4,.40,.47,0),(2.6,.43,.50,.0),(3.4,.44,.54,.03),(4.4,.40,.52,.06),(5.6,.29,.40,.12),(7.0,.17,.27,.2),(8.3,.07,.16,.27),(8.9,.02,.08,.3)],g)
        loft([(2.95,.02,.02,.5),(3.15,.24,.22,.56),(3.6,.27,.32,.60),(4.1,.24,.27,.58),(4.6,.10,.08,.52)],glass(),16)
        wing(ellipse_wing(5.61,2.54,2.35,.28,-.33,6,.13,.07),g); wing(ellipse_wing(1.6,1.25,7.35,.3,.28,0,.1,.07),g)
        wing([(.1,7.25,1.5,0,.09),(.7,7.45,1.25,0,.09),(1.15,7.75,.95,0,.08),(1.4,8.05,.55,0,.07)],g,mirror=False,vertical=True)
        for s in(1,-1): box((3.5,s*1.5,-.38),(1.0,.55,.2),flat((.3,.36,.3)))
        for s in(1,-1):
            z=-.33+math.tan(math.radians(6))*3.9; roundel(3.55,s*3.9,z+.13,.62,[(1,BLUE),(.4,RED)],s*6); roundel(3.55,s*3.9,z-.13,.55,[(1,BLUE),(.67,WHITE),(.34,RED)],s*6,up=-1)
            roundel(6.0,s*.285,.15,.27,[(1.18,YEL),(1,BLUE),(.67,WHITE),(.34,RED)],normal='y',up=s)
        B.props=[prop(.32,0,0,3.27,3,flat(BLK))]
    return B.root,B.props
def he111():
    with build('he111') as B:
        g=camo((.028,.04,.03),(.04,.055,.035),(.32,.42,.48),.25); gl=glass()
        loft([(0,.05,.05,-.05),(.25,.42,.40,-.05),(.8,.68,.66,0),(1.6,.80,.82,.05),(2.6,.82,.92,.08)],gl,28); loft([(2.55,.82,.92,.08),(5,.82,.98,.1),(8,.72,.86,.16),(11,.5,.62,.28),(14,.25,.36,.42),(16.2,.05,.12,.5)],g,28)
        wing([(.6,3.4,4.3,-.45,.17),(2.9,3.55,3.9,-.3,.16),(6,4.2,3.0,.0,.13),(9,4.95,2.0,.32,.1),(10.8,5.5,1.05,.52,.08),(11.3,5.85,.4,.57,.07)],g); wing(ellipse_wing(4.0,2.1,12.9,.35,.45,0,.1,.07),g)
        wing([(.3,12.7,2.7,0,.09),(1.2,13.1,2.4,0,.09),(2.0,13.7,1.8,0,.08),(2.45,14.3,.9,0,.07)],g,mirror=False,vertical=True)
        P=[]
        for s in(1,-1):
            loft([(1.2,.05,.05,-.3),(1.35,.3,.3,-.3),(1.7,.45,.5,-.3),(3,.5,.6,-.3),(5,.45,.55,-.25),(7,.15,.2,-.1)],g,18,y0=s*2.75); P.append(prop(1.45,s*2.75,-.3,3.5,3,flat(BLK)))
            z=.36
            for r,c in((1.0,WHITE),(.8,BLK)):
                for a,b in((1.9,.52),(.52,1.9)): 
                    w=.13 if c is WHITE else 0; box((5.75,s*8.6,z+(.14 if c is WHITE else .15)),(a*.8,(b*.8 if a>b else b*.8),.01) if c is BLK else (a*.8+(.14 if a<b else 0),b*.8+(.14 if b<a else 0),.008),flat(c),rot=(s*6,0,0))
        B.props=P
    return B.root,B.props
def zero():
    with build('zero') as B:
        g=mat('amber',(.36,.37,.30),.45); k=flat(BLK,.4)
        loft([(0,.03,.03,0),(.2,.18,.18,0),(.4,.22,.22,0)],flat((.35,.35,.36),.3,1),18); loft([(.38,.42,.42,0),(.5,.55,.57,0),(1.35,.60,.62,0)],k,26); loft([(1.3,.57,.60,0),(2.6,.56,.62,.03),(3.6,.50,.60,.06),(5,.38,.48,.1),(6.8,.2,.29,.17),(8.4,.07,.13,.23),(9.0,.02,.05,.25)],g,26)
        loft([(2.6,.02,.02,.58),(2.85,.28,.25,.66),(3.4,.31,.36,.70),(4.3,.28,.32,.68),(5.3,.1,.1,.6)],glass(),16)
        wing([(.3,1.9,2.55,-.38,.14),(2,2.0,2.3,-.18,.13),(4,2.2,1.85,.02,.11),(5.4,2.42,1.4,.17,.09),(5.85,2.62,.95,.22,.08),(6.0,2.85,.4,.24,.07)],g); wing([(.1,7.2,1.35,.25,.09),(1.5,7.45,1.0,.25,.08),(2.15,7.7,.6,.25,.07),(2.25,7.85,.3,.25,.07)],g)
        wing([(.15,6.9,1.9,0,.09),(.9,7.4,1.45,0,.09),(1.5,7.9,.9,0,.08),(1.7,8.2,.4,0,.07)],g,mirror=False,vertical=True)
        R=(.42,.012,.018)
        for s in(1,-1): roundel(3.15,s*4.15,.03+.125,.62,[(1,R)],s*6); roundel(3.15,s*4.15,.03-.125,.62,[(1,R)],s*6,up=-1); roundel(5.6,s*.36,.12,.38,[(1,R)],normal='y',up=s)
        B.props=[prop(.22,0,0,2.9,3,flat((.25,.25,.26),.3,1))]
    return B.root,B.props
def b29():
    with build('b29') as B:
        g=noise_mat('alu',(.50,.52,.54),(.62,.64,.66),1.2,.28,.9,0)
        loft([(0,.1,.1,0),(.3,.75,.75,0),(1.0,1.2,1.2,0),(1.9,1.42,1.42,0)],glass(),28); loft([(1.85,1.42,1.42,0),(3,1.45,1.45,0),(19,1.45,1.45,0),(23,1.15,1.2,.15),(27,.65,.75,.35),(29.8,.25,.3,.5)],g,30)
        wing([(1.2,9.6,5.2,-.35,.2),(8,10.2,4.1,.2,.17),(15,10.9,2.9,.75,.13),(20.5,11.55,2.0,1.2,.1),(21.5,12.0,1.0,1.28,.08)],g); wing([(.4,24.2,3.4,.4,.11),(5,24.9,2.2,.4,.1),(6.4,25.5,1.1,.4,.08)],g)
        wing([(.6,20.8,8.2,0,.08),(2.2,23.0,5.6,0,.09),(4.2,24.3,4.0,0,.09),(5.9,25.4,2.6,0,.08),(6.4,26.2,1.2,0,.07)],g,mirror=False,vertical=True)
        P=[]
        for y in(4.4,9.0):
            for s in(1,-1):
                z=-.25+y*.05; loft([(6.6,.5,.55,z),(6.9,.75,.85,z),(8.5,.78,.95,z),(11,.6,.7,z),(13.5,.15,.2,z+.2)],g,20,y0=s*y); P.append(prop(6.4,s*y,z,5.05,4,flat(BLK),.3))
        for s in(1,-1):
            for r,c in((.95,BLUE),): roundel(12.2,s*15.6,.78+.24,r,[(1,c)],s*4.5)
            a=[]; 
            st=[(math.sin(2*math.pi*k/10)*(.9 if k%2==0 else .36),math.cos(2*math.pi*k/10)*(.9 if k%2==0 else .36)) for k in range(10)]; o=mesh_obj('star',[(0,0,0)]+[(b,a_,0) for a_,b in st],[(0,1+k,1+(k+1)%10) for k in range(10)],flat(WHITE),False); o.location=(12.2,s*15.6,.78+.255); o.rotation_euler=(math.radians(s*4.5),0,0)
            for d in(1,-1): box((12.2,s*15.6+d*1.45,.78+.25+d*s*0),(.5,.95,.01),flat(WHITE),rot=(s*4.5,0,0))
        B.props=P
    return B.root,B.props
def camel():
    with build('camel') as B:
        o=noise_mat('pc10',(.05,.045,.018),(.075,.065,.028),3,.8,0,.15); l=mat('linen',(.52,.45,.32),.85); w=flat((.2,.11,.05),.6); m=flat((.3,.3,.3),.35,1)
        lathe('cowl',[(.05,0),(.44,0),(.5,.1),(.5,.62)],m,28).rotation_euler=(0,math.pi/2,0)
        loft([(.6,.42,.46,-.02,3),(1.6,.42,.52,.02,3.5),(2.4,.40,.48,0,4),(3.6,.28,.33,.02,5),(5.0,.10,.17,.06,5),(5.5,.03,.1,.07,4)],o,20)
        for z,dih,x in((1.02,0,.5),(-.45,5,.96)):
            S=[(y,x,1.37,z+math.tan(math.radians(dih))*y,.06) for y in(0,1.5,3.0,3.9)]+[(4.17,x+.12,1.1,z+math.tan(math.radians(dih))*4.17,.05),(4.27,x+.35,.6,z+math.tan(math.radians(dih))*4.27,.04)]; wing(S,o)
        for s in(1,-1):
            for x1,x2 in((.65,1.1),(1.6,2.05)): cyl((x1,s*2.9,1.0),(x2,s*2.9,-.2),.035,w,8); cyl((x1,s*.45,1.0),(x1+.15,s*.38,.4),.03,w,8)
            roundel(1.18,s*3.35,1.02+.055,.5,[(1,BLUE),(.67,WHITE),(.34,RED)]); roundel(3.1,s*.345,.02,.3,[(1.1,WHITE),(1,BLUE),(.67,WHITE),(.34,RED)],normal='y',up=s)
            cyl((1.1,s*.35,-.45),(1.0,s*.7,-1.15),.03,w,8); lathe('wheel',[(0,-.05),(.33,-.05),(.33,.05),(0,.05)],flat((.05,.05,.05)),20).matrix_world=Matrix.Translation((1.0,s*.78,-1.15))@Matrix.Rotation(math.pi/2,4,'X')
        wing([(0,4.75,.95,.1,.05),(.9,4.85,.8,.1,.05),(1.25,5.05,.5,.1,.05)],o); wing([(.1,5.0,.75,0,.05),(.55,4.95,.9,0,.05),(.8,5.15,.6,0,.05)],flat(WHITE),mirror=False,vertical=True)
        for y in(-.14,.14): cyl((.75,y,.52),(1.5,y,.52),.03,flat(BLK),8)
        B.props=[prop(-.08,0,0,2.6,2,w,.2)]
    return B.root,B.props
def dr1():
    with build('dr1') as B:
        r=noise_mat('red',(.30,.015,.012),(.40,.03,.02),3,.6,0,.1); w=flat((.2,.11,.05),.6); m=flat((.32,.32,.32),.35,1)
        lathe('cowl',[(.05,0),(.42,0),(.49,.08),(.5,.55)],r,28).rotation_euler=(0,math.pi/2,0); loft([(.52,.42,.44,0,3),(1.4,.40,.48,0,3.5),(2.4,.36,.42,0,4),(3.8,.22,.27,.03,5),(5.3,.03,.12,.06,4)],r,20)
        for half,z,x in((3.6,1.28,.35),(3.12,.42,.62),(2.87,-.5,.85)): wing([(y,x,1.0,z,.12) for y in(0,half*.5,half*.92)]+[(half*.98,x+.06,.85,z,.1),(half,x+.2,.5,z,.07)],r)
        for s in(1,-1):
            cyl((.85,s*2.55,1.28),(1.3,s*2.55,-.45),.045,r,8); cyl((.7,s*.35,1.25),(.8,s*.35,.4),.03,w,8)
            for c,t,h in((WHITE,.42,.004),(BLK,.28,.008)): box((.85,s*3.0,1.28+.062+h),(.86 if c is WHITE else .74,t*.62,.004),flat(c)); box((.85,s*3.0,1.28+.062+h),(t*.62,.86 if c is WHITE else .74,.004),flat(c))
            for c,t,h in((WHITE,.40,.006),(BLK,.26,.012)): box((3.2,s*(.315+h),.02),(.62 if c is WHITE else .52,.004,t*.5),flat(c)); box((3.2,s*(.315+h),.02),(t*.5,.004,.62 if c is WHITE else .52),flat(c))
            cyl((1.05,s*.32,-.45),(.95,s*.66,-1.1),.03,w,8); lathe('wheel',[(0,-.05),(.34,-.05),(.34,.05),(0,.05)],flat((.05,.05,.05)),20).matrix_world=Matrix.Translation((.95,s*.74,-1.1))@Matrix.Rotation(math.pi/2,4,'X')
        wing([(0,4.5,1.15,.1,.05),(1.0,4.85,.75,.1,.05),(1.35,5.1,.45,.1,.05)],r); wing([(.12,5.05,.62,0,.05),(.45,4.98,.75,0,.05),(.72,5.15,.5,0,.05)],flat(WHITE),mirror=False,vertical=True)
        for y in(-.14,.14): cyl((.7,y,.5),(1.4,y,.5),.03,flat(BLK),8)
        B.props=[prop(-.08,0,0,2.6,2,w,.2)]
    return B.root,B.props
def huey():
    with build('huey') as B:
        g=noise_mat('od',(.035,.038,.018),(.05,.053,.026),2,.7,0,.05); k=flat(BLK,.5)
        loft([(0,.05,.05,-.35),(.25,.55,.42,-.3),(.9,.95,.78,-.12,2.4),(1.8,1.2,1.05,.12,3),(2.6,1.28,1.18,.2,4),(5.2,1.28,1.18,.2,4),(6.3,1.0,.95,.38,3),(7.2,.5,.55,.62),(7.6,.34,.42,.68)],g,28); loft([(7.4,.36,.44,.68),(11.5,.17,.24,.85),(12.6,.12,.2,.95)],g,16)
        loft([(.62,.5,.02,.42),(1.1,.92,.42,.42,2.6),(1.75,1.12,.62,.5,3),(1.95,1.15,.55,.55,3)],glass(),24); loft([(3.0,.35,.1,1.4),(3.5,.62,.42,1.55),(5.2,.6,.42,1.55),(6.4,.3,.25,1.35)],g,18)
        for s in(1,-1): box((3.6,s*1.275,.12),(2.3,.03,1.35),flat((.008,.008,.009))); cyl((1.0,s*1.3,-1.55),(5.6,s*1.3,-1.55),.05,k,8); cyl((2.2,s*.9,-.85),(2.2,s*1.3,-1.55),.045,k,8); cyl((4.6,s*.9,-.85),(4.6,s*1.3,-1.55),.045,k,8); wing([(.1,9.6,.7,.8,.1),(1.4,9.8,.5,.8,.1)],g,mirror=True) if s==1 else None
        wing([(0,12.0,1.1,0,.09),(1.1,12.7,.85,0,.09),(1.9,13.3,.6,0,.08)],g,mirror=False,vertical=True).pop().location.z=.95
        cyl((4.2,0,1.85),(4.2,0,2.55),.08,k,10); R=bpy.data.objects.new('rotor',None); bpy.context.collection.objects.link(R); R.location=(4.2,0,2.55)
        for s in(1,-1): b=box((0,s*3.7,0),(.53,7.1,.05),k); b.parent=R
        B.props=[R]
    return B.root,B.props
def mark1():
    """British Mark I (male), 1916: rhomboid frames, 8.05 m hull, 4.19 m over sponsons"""
    with build('mk1') as B:
        g=noise_mat('mk',(.075,.068,.045),(.13,.115,.075),2.2,.85,.1,.5); t=noise_mat('trk',(.03,.026,.02),(.075,.06,.045),6,.9,.4,.6); k=flat(BLK,.5,.6)
        P=[(.0,1.55),(.25,2.05),(.9,2.32),(2.0,2.36),(5.4,2.02),(7.3,1.45),(7.95,1.0),(7.85,.55),(7.2,.18),(5.6,.02),(3.0,0),(1.8,.18),(.6,.9)]
        def slab(P,y0,y1,m,name): n=len(P); V=[(x,y0,z) for x,z in P]+[(x,y1,z) for x,z in P]; return mesh_obj(name,V,[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)],m,False)
        for s in(1,-1):
            slab([(x*.985+.06,z*.965+.04) for x,z in P],s*.86,s*1.37,g,'frame')
            L=[np.array(p) for p in P]; seg=[]; 
            for a,b in zip(L,L[1:]+L[:1]):
                n=max(1,int(np.linalg.norm(b-a)/.2)); seg+=[(a+(b-a)*(i+.5)/n,b-a) for i in range(n)]
            for c,d in seg: box((c[0],s*1.115,c[1]),(.17,.53,.07),t,rot=(0,-math.degrees(math.atan2(d[1],d[0])),0))
            loft([(2.9,.05,.36,1.12,6),(3.2,.38,.46,1.12,6),(4.6,.38,.46,1.12,6),(5.1,.05,.36,1.12,6)],g,16,y0=s*1.72); cyl((3.35,s*1.95,1.18),(1.75,s*2.0,1.18),.06,k,12); lathe('mant',[(0,0),(.28,0),(.28,.3),(0,.3)],g,14).matrix_world=Matrix.Translation((3.2,s*1.92,1.0))
        box((3.6,0,1.15),(5.8,1.74,1.5),g); box((1.55,0,2.28),(1.0,1.15,.62),g,bevel=.05)
        for y in(-.32,.32): box((1.04,y,2.34),(.02,.34,.2),k)
        for y in(-.45,.45): cyl((7.4,y,1.0),(9.3,y,.45),.05,g,8); lathe('tw',[(0,-.05),(.65,-.05),(.65,.05),(0,.05)],t,22).matrix_world=Matrix.Translation((9.4,y,.65))@Matrix.Rotation(math.pi/2,4,'X')
    return B.root,[]
def t34():
    """T-34/76 (1942): 6.68 m long, 3.0 m wide, sloped armour, five road wheels a side"""
    with build('t34') as B:
        g=noise_mat('gr',(.035,.045,.02),(.07,.08,.04),2.5,.8,.1,.4); t=noise_mat('trk',(.03,.027,.024),(.08,.07,.06),6,.85,.6,.5); k=flat(BLK,.6,.5); w=flat((.05,.06,.035),.8)
        def prism(P,y0a,y1a,m): n=len(P); V=[(x,-y0a if z<1.0 else -y1a,z) for x,z in P]+[(x,y0a if z<1.0 else y1a,z) for x,z in P]; return mesh_obj('hull',V,[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m,False)
        prism([(.15,.95),(1.55,1.62),(5.2,1.62),(5.95,1.02),(5.6,.5),(.7,.45)],1.46,1.05,g); box((3.1,0,.75),(5.0,1.8,.55),g)
        for s in(1,-1):
            for i,x in enumerate((1.15,2.05,2.95,3.95,4.85)): lathe('rw',[(0,-.2),(.415,-.2),(.415,-.03),(.3,0),(.12,-.05),(0,-.05)],w,26).matrix_world=Matrix.Translation((x,s*1.22,.48))@Matrix.Rotation(-s*math.pi/2,4,'X')
            for x,z,r in((.35,.72,.3),(5.65,.75,.32)): lathe('sp',[(0,-.2),(r,-.2),(r,0),(0,0)],w,20).matrix_world=Matrix.Translation((x,s*1.22,z))@Matrix.Rotation(-s*math.pi/2,4,'X')
            path=[(.02,.72),(.12,1.02),(.4,1.08),(2.5,.95),(4.0,.95),(5.6,1.12),(5.95,1.0),(6.03,.7),(5.8,.45),(5.0,.03),(1.1,.03),(.25,.42)]; L=[np.array(p) for p in path]
            for a,b in zip(L,L[1:]+L[:1]):
                n=max(1,int(np.linalg.norm(b-a)/.17)); 
                for i in range(n): c=a+(b-a)*(i+.5)/n; d=b-a; box((c[0],s*1.22,c[1]),(.15,.5,.045),t,rot=(0,-math.degrees(math.atan2(d[1],d[0])),0))
            box((3.1,s*1.25,1.16),(5.9,.52,.03),g); cyl((3.6,s*1.2,1.45),(5.2,s*1.2,1.45),.17,g,14)
        T=loft([(1.55,.45,.2,1.9,3),(1.9,.72,.34,1.92,3),(3.0,.85,.38,1.95,3),(3.6,.7,.36,1.95,3),(4.0,.4,.25,1.95,3)],g,24); cyl((1.9,0,1.92),(-1.1,0,2.0),.065,g,14); cyl((1.85,0,1.92),(1.3,0,1.93),.17,g,14,.13); lathe('hatch',[(0,.05),(.45,.05),(.5,0)],g,20).matrix_world=Matrix.Translation((2.95,0,2.3))
    return B.root,[]
