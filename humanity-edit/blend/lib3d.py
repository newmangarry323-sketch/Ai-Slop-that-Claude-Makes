import bpy,sys,time,math,os
from mathutils import Vector,Matrix,Euler
if os.environ.get('HUM'): os.chdir(os.environ['HUM'])          # media/, si3d/, nasa3d/ and dem/ are read from here
NASA=os.environ.get('NASA_3D','ext/nasa-3d-resources')+'/'      # github.com/nasa/NASA-3D-Resources
def reset(w=1280,h=720,spp=16,bounces=4,threads=0,denoise=True,look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
    s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.adaptive_min_samples=max(4,spp//3)
    c.max_bounces=bounces; c.diffuse_bounces=2; c.glossy_bounces=2; c.transmission_bounces=4; c.transparent_max_bounces=8; c.caustics_reflective=False; c.caustics_refractive=False
    c.use_denoising=denoise; c.denoiser='OPENIMAGEDENOISE'; c.sample_clamp_indirect=4
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.render.use_persistent_data=True; s.render.fps=30
    if threads: s.render.threads_mode='FIXED'; s.render.threads=threads
    s.view_settings.view_transform='AgX'
    try: s.view_settings.look=look
    except Exception: pass
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_depth='8'; s.render.image_settings.compression=15
    w=bpy.data.worlds.new('W'); s.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(0.004,0.005,0.008,1); bg.inputs[1].default_value=1
    return s
def bbox(obs):
    bpy.context.view_layer.update(); P=[o.matrix_world@Vector(c) for o in obs if o.type=='MESH' for c in o.bound_box]
    return Vector([min(p[i] for p in P) for i in range(3)]),Vector([max(p[i] for p in P) for i in range(3)])
def load(path,size=2.0,axis=None,rot=None):
    """import and normalise: centred on origin, largest dimension = size. returns parent empty"""
    b=set(bpy.data.objects); e=path.rsplit('.',1)[1].lower()
    if e in('glb','gltf'): bpy.ops.import_scene.gltf(filepath=path)
    elif e=='stl': bpy.ops.wm.stl_import(filepath=path)
    elif e=='obj': bpy.ops.wm.obj_import(filepath=path)
    elif e=='fbx': bpy.ops.import_scene.fbx(filepath=path)
    new=[o for o in bpy.data.objects if o not in b]
    for o in [o for o in new if o.type in('LIGHT','CAMERA')]: bpy.data.objects.remove(o); 
    new=[o for o in bpy.data.objects if o not in b]; r=bpy.data.objects.new('root',None); bpy.context.collection.objects.link(r)
    for o in new:
        if o.parent is None: o.parent=r
    if rot: r.rotation_euler=Euler([math.radians(a) for a in rot])
    lo,hi=bbox(new); k=size/max(hi-lo); c=(lo+hi)/2
    p=bpy.data.objects.new('pivot',None); bpy.context.collection.objects.link(p); r.parent=p; r.location=-c*k; r.scale=(k,k,k); bpy.context.view_layer.update(); return p,new
def area(loc,energy,size,color=(1,1,1),target=(0,0,0),sy=None):
    l=bpy.data.lights.new('A','AREA'); l.energy=energy; l.size=size; l.color=color
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new('A',l); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def sun(direction,strength,angle=.5,color=(1,1,1)):
    l=bpy.data.lights.new('S','SUN'); l.energy=strength; l.angle=math.radians(angle); l.color=color; o=bpy.data.objects.new('S',l); bpy.context.collection.objects.link(o); o.rotation_euler=Vector(direction).to_track_quat('-Z','Y').to_euler(); return o
def camera(lens=50):
    c=bpy.data.cameras.new('C'); c.lens=lens; c.sensor_width=36; c.sensor_fit='AUTO'; o=bpy.data.objects.new('C',c); bpy.context.collection.objects.link(o); bpy.context.scene.camera=o; return o
def look(cam,loc,target=(0,0,0),roll=0):
    cam.location=Vector(loc); cam.rotation_euler=((Vector(target)-Vector(loc)).to_track_quat('-Z','Y')@Euler((0,0,math.radians(roll))).to_quaternion()).to_euler()
def mat(name,color=(.8,.8,.8),rough=.5,metal=0,emit=None,estr=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=estr
    return m
def shoot(path): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
