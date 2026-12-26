import bpy, sys, math, random
from mathutils import Vector
which, out, samples = sys.argv[1], sys.argv[2], int(sys.argv[3])
D=__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'tex/')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.device='CPU'
sc.render.resolution_x,sc.render.resolution_y=(1600,1000); sc.render.resolution_percentage=int(sys.argv[4]) if len(sys.argv)>4 else 100
sc.view_settings.view_transform='AgX' if False else 'Standard'
def mat(n,c=None,rough=.5,img=None,metal=0,spec=.5,trans=0,coat=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    if c: b.inputs['Base Color'].default_value=(*[ (x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in [int(c[i:i+2],16)/255 for i in (1,3,5)]],1)
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12
    if img:
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(D+img); t.interpolation='Cubic'; m.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
    return m
def obj(name,verts,faces,mats,uv=None,idx=None,smooth=False):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); 
    for m in mats: me.materials.append(m)
    if uv:
        l=me.uv_layers.new()
        for i,p in enumerate(me.polygons):
            for k,li in enumerate(p.loop_indices): l.data[li].uv=uv[i][k]
    if idx:
        for p,i in zip(me.polygons,idx): p.material_index=i
    if smooth:
        for p in me.polygons: p.use_smooth=True
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def bevel(o,w,s=3):
    m=o.modifiers.new('b','BEVEL'); m.width=w; m.segments=s; m.limit_method='ANGLE'; m.angle_limit=.6; return o
def box(name,sx,sy,sz,m,loc=(0,0,0),rot=(0,0,0),bev=.002,seg=3):
    x,y,z=sx/2,sy/2,sz/2
    v=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    f=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    o=obj(name,v,f,[m],smooth=True); o.location=loc; o.rotation_euler=rot; return bevel(o,bev,seg)
def lathe(name,prof,m,loc=(0,0,0),n=96,label=None,lm=None,squash=1):
    v=[];f=[];uv=[];idx=[]
    for r,z in prof:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.sin(a),-r*math.cos(a)*squash,z))
    for j in range(len(prof)-1):
        z0,z1=prof[j][1],prof[j+1][1]
        for i in range(n):
            k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
            on=label and z0>=label[0]-1e-6 and z1<=label[1]+1e-6 and z1>z0
            # front of the sheet faces -y
            u=lambda q:((q/n)+.5)
            u0=(i/n+.5)%1; u1=u0+1/n
            t=lambda z:(z-label[0])/(label[1]-label[0]) if on else 0
            uv.append([(u0,t(z0)),(u1,t(z0)),(u1,t(z1)),(u0,t(z1))]); idx.append(1 if on else 0)
    o=obj(name,v,f,[m]+([lm] if lm else []),uv,idx,True); o.location=loc; return o
def light(loc,to,size,power,c=(1,1,1),sy=None):
    l=bpy.data.lights.new('l','AREA'); l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size; l.energy=power; l.color=c
    o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
def cam(loc,to,lens,f=0,dist=None):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); sc.camera=o
    if f: c.dof.use_dof=True; c.dof.aperture_fstop=f; c.dof.focus_distance=dist or (Vector(to)-Vector(loc)).length
def sweep(c,back,w=6,rough=.6):
    m=mat('floor',c,rough); r=.5; p=[(-3,0)]+[(back-r+r*math.sin(a),r-r*math.cos(a)) for a in [i*math.pi/2/16 for i in range(17)]]+[(back,4)]
    v=[];f=[]
    for y,z in p: v+=[(-w,y,z),(w,y,z)]
    for i in range(len(p)-1): f.append((2*i,2*i+1,2*i+3,2*i+2))
    obj('floor',v,f,[m],smooth=True)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.9,.95,1,1)
random.seed(4)
def rcard(name,W,H,T,front,back,edge,loc,rot):
    n=8; R=.0022; pts=[]
    for cx,cy,a0 in [(W/2-R,H/2-R,0),(-W/2+R,H/2-R,90),(-W/2+R,-H/2+R,180),(W/2-R,-H/2+R,270)]:
        for i in range(n+1): a=math.radians(a0+90*i/n); pts.append((cx+R*math.cos(a),cy+R*math.sin(a)))
    k=len(pts); v=[(x,y,T/2) for x,y in pts]+[(x,y,-T/2) for x,y in pts]
    f=[tuple(range(k)),tuple(reversed(range(k,2*k)))]+[(i,i+k,(i+1)%k+k,(i+1)%k) for i in range(k)]
    U=lambda x,y,m=1:((m*x/W)+.5,y/H+.5)
    uv=[[U(*p) for p in pts],[U(*p,-1) for p in reversed(pts)]]+[[(0,0)]*4]*k
    o=obj(name,v,f,[front,back,edge],uv,[0,1]+[2]*k); o.location=loc; o.rotation_euler=rot; return o
if which=='cards':
    w.node_tree.nodes['Background'].inputs[1].default_value=.25
    sweep('#1DC9A5',3,rough=.55)
    F=mat('f',img='front.png',rough=.42); B=mat('b',img='back.png',rough=.5); E=mat('e','#f3f3f1',.7); K=mat('k','#1DC9A5',.5)
    W,H,T=.085,.05,.0006; s=10; W*=s;H*=s;T*=s*1.0; n=18
    for i in range(n): rcard('s',W,H,T,F,B,K,(-.42+random.uniform(-.004,.004),.12+random.uniform(-.004,.004),T*(i+.5)*1.03),(0,0,math.radians(24)+random.uniform(-.02,.02)))
    top=n*T*1.03
    rcard('l',W,H,T,B,F,K,(.42,-.13,T*.5),(0,0,math.radians(24)))
    rcard('m',W,H,T,F,B,K,(.30,.42,H*.5*math.sin(math.radians(68))+.004),(math.radians(68),0,math.radians(16)))
    box('block',.62,.16,.3,mat('bl','#19b393',.6),(.36,.62,.15),(0,0,math.radians(16)),.012)
    light((-2.2,-.6,2.6),(0,0,0),1.2,95,(1,.97,.93)); light((2.4,-1.6,1.6),(0,0,0),1.6,18,(.85,.95,1)); light((0,2.2,2.8),(0,.2,0),2,30)
    cam((.0,-2.12,1.86),(.03,.09,.07),50,9)
if which=='bottles':
    w.node_tree.nodes['Background'].inputs[1].default_value=.36
    sweep('#DCEFE9',2.2,rough=.7)
    wh=mat('wh','#f7f8f7',.32,coat=.3); bk=mat('bk','#060607',.36,coat=.25); te=mat('te','#1DC9A5',.36,coat=.3)
    L1=mat('l1',img='label.png',rough=.36,coat=.25); L2=mat('l2',img='label2.png',rough=.34,coat=.3)
    def body(R,h,neck,shoulder,lo,hi):
        p=[(0,0),(R-.03,0)]+[(R-.03+.03*math.sin(a),.03-.03*math.cos(a)) for a in [i*math.pi/2/8 for i in range(1,9)]]
        p+=[(R,lo),(R,hi)]
        H0=h-shoulder
        p+=[(R,H0)]
        for i in range(1,17):
            u=i/16; e=u*u*(3-2*u); p.append((R+(neck-R)*e,H0+shoulder*u))
        return p
    # spray bottle
    x=-.42; R=.17; lathe('spray',body(R,.66,.062,.2,.07,.44)+[(.062,.70),(0,.70)],wh,(x,0,0),label=(.07,.44),lm=L1)
    lathe('collar',[(0,.68),(.078,.68),(.08,.685),(.08,.755),(.074,.765),(0,.765)],bk,(x,0,0),64)
    head=box('head',.30,.092,.085,bk,(x-.035,0,.835),(0,math.radians(3),0),.026,6); box('stem',.085,.08,.12,bk,(x+.03,0,.79),(0,0,0),.02,5)
    lathe('nozzle',[(0,-.03),(.031,-.03),(.036,-.02),(.036,.03),(.03,.036),(0,.036)],te,(0,0,0),40).matrix_world=__import__('mathutils').Matrix.Translation((x-.2,0,.84))@__import__('mathutils').Matrix.Rotation(math.radians(90),4,'Y')
    # the trigger: a bent bar
    pts=[(-.075,.80),(-.105,.75),(-.118,.69),(-.112,.63),(-.125,.585)]
    for a,b in zip(pts,pts[1:]):
        dx,dz=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dz); box('tr',l+.026,.05,.024,te,(x+(a[0]+b[0])/2,0,(a[1]+b[1])/2),(0,-math.atan2(dz,dx),0),.01,4)
    # litre bottle
    x=.02; R=.2; lathe('litre',body(R,.82,.07,.2,.08,.58)+[(.07,.85),(0,.85)],bk,(x,.16,0),label=(.08,.58),lm=L2)
    lathe('cap',[(0,.84),(.088,.84),(.092,.848),(.092,.955),(.084,.965),(0,.965)],te,(x,.16,0),64)
    # folded cloths
    for i,m in enumerate([te,wh,te,bk]):
        c=box('cloth',.44+random.uniform(-.01,.01),.32,.058,mat('c%d'%i,['#1DC9A5','#f1f5f3','#1DC9A5','#1b1b1c'][i],.95),(.54,-.02,.03+i*.06),(0,0,math.radians(-14+random.uniform(-3,3))),.027,6)
        d=c.modifiers.new('sub','SUBSURF'); d.levels=d.render_levels=3; d.subdivision_type='SIMPLE'
        t=bpy.data.textures.new('n%d'%i,'CLOUDS'); t.noise_scale=.012; q=c.modifiers.new('dis','DISPLACE'); q.texture=t; q.strength=.006; q.mid_level=.5
    light((-2.0,-1.6,2.4),(0,0,.4),1.3,85,(1,.98,.95)); light((2.2,-1.0,1.4),(0,0,.4),1.4,26,(.88,1,.97)); light((.2,1.6,2.4),(0,0,.5),1.8,34)
    cam((.10,-3.1,.86),(.06,0,.43),58,11)
sc.render.image_settings.file_format='PNG'; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
