# the aeroplane, in Blender's axes: nose towards +Y, X to its right, Z up; web z = -Y
import bpy,math,numpy as np
from mathutils import Vector,Matrix
S='./'; L=17.2
PROF=[(0,.02,-.30),(.12,.24,-.29),(.4,.47,-.25),(.9,.75,-.18),(1.7,1.03,-.08),(2.8,1.25,-.02),(4,1.32,0),(11.2,1.32,0),(13,1.13,.12),(14.8,.76,.34),(16.4,.36,.56),(17.0,.17,.63),(17.2,.05,.65)]
def pchip(xs,ys,x):
    xs=np.array(xs,float); ys=np.array(ys,float); h=np.diff(xs); d=np.diff(ys)/h; m=np.zeros(len(xs)); m[0],m[-1]=d[0],d[-1]
    for i in range(1,len(xs)-1): m[i]=0 if d[i-1]*d[i]<=0 else 3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i])
    i=min(len(h)-1,max(0,np.searchsorted(xs,x)-1)); t=(x-xs[i])/h[i]
    return float((2*t**3-3*t*t+1)*ys[i]+(t**3-2*t*t+t)*h[i]*m[i]+(-2*t**3+3*t*t)*ys[i+1]+(t**3-t*t)*h[i]*m[i+1])
def body(z): return pchip([p[0] for p in PROF],[p[1] for p in PROF],z),pchip([p[0] for p in PROF],[p[2] for p in PROF],z)
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def obj(name,v,f,mat=None,smooth=True,uv=None):
    m=bpy.data.meshes.new(name); m.from_pydata([tuple(a) for a in v],[],f); m.update(); o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    for p in m.polygons: p.use_smooth=smooth
    if uv is not None:
        l=m.uv_layers.new(name='uv')
        for i,q in enumerate(uv): l.data[i].uv=q
    return o
def mat(name,color,rough=.4,metal=0,coat=0,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*[(c/255)**2.2 for c in color],1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.05
    if 'emit' in k: b.inputs['Emission Color'].default_value=(*k['emit'],1); b.inputs['Emission Strength'].default_value=k.get('power',1)
    return m
def image(m,path,space='uv',scale=(1,1)):
    n=m.node_tree; t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(path,check_existing=True); b=n.nodes['Principled BSDF']; n.links.new(t.outputs[0],b.inputs['Base Color'])
    if space=='uv': c=n.nodes.new('ShaderNodeUVMap'); c.uv_map='uv'; mp=n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(*scale,1); n.links.new(c.outputs[0],mp.inputs[0]); n.links.new(mp.outputs[0],t.inputs[0])
    return t
def livery():
    m=mat('livery',(238,232,220),.28,0,.8); n=m.node_tree; t=image(m,S+'livery.png','none'); t.extension='EXTEND'; N=lambda k:n.nodes.new(k); lk=n.links.new
    c=N('ShaderNodeTexCoord'); s=N('ShaderNodeSeparateXYZ'); lk(c.outputs['Object'],s.inputs[0]); ab=N('ShaderNodeMath'); ab.operation='ABSOLUTE'; lk(s.outputs[0],ab.inputs[0]); at=N('ShaderNodeMath'); at.operation='ARCTAN2'; lk(ab.outputs[0],at.inputs[0]); lk(s.outputs[2],at.inputs[1])
    v=N('ShaderNodeMapRange'); v.inputs[1].default_value=0; v.inputs[2].default_value=math.pi; v.inputs[3].default_value=1; v.inputs[4].default_value=0; lk(at.outputs[0],v.inputs[0]); u=N('ShaderNodeMapRange'); u.inputs[1].default_value=0; u.inputs[2].default_value=-L; u.inputs[3].default_value=0; u.inputs[4].default_value=1; lk(s.outputs[1],u.inputs[0])
    # the name has to read from left to right on either side
    q=N('ShaderNodeCombineXYZ'); lk(u.outputs[0],q.inputs[0]); lk(v.outputs[0],q.inputs[1]); lk(q.outputs[0],t.inputs[0]); return m
def box(name,size,at,m,bevel=.02,seg=3,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at,rotation=rot); o=bpy.context.object; o.name=name; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=min(bevel,min(size)*.49); b.segments=seg; b.limit_method='NONE' if False else 'ANGLE'
    o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    if bevel: w=o.modifiers.new('w','WEIGHTED_NORMAL')
    return o
def rod(name,a,b,r,m,seg=16,r2=None):
    a,b=Vector(a),Vector(b); d=b-a; bpy.ops.mesh.primitive_cone_add(vertices=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler()); o=bpy.context.object; o.name=name; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return o
def lathe(name,pts,m,seg=48,at=(0,0,0)):
    # pts: (radius, along) with along running backwards from the nose
    v=[];f=[]
    for r,z in pts:
        for k in range(seg): a=k/seg*2*math.pi; v.append((at[0]+math.sin(a)*r,at[1]-z,at[2]+math.cos(a)*r))
    for i in range(len(pts)-1):
        for k in range(seg): a=i*seg+k; b=i*seg+(k+1)%seg; f.append((a,a+seg,b+seg,b))
    return obj(name,v,f,m)
def wing(name,span,c0,c1,sweep,th,dih,m,n=36,rows=20,uv=False):
    # half a wing to +X; leading edge 30 % before the axis
    v=[];f=[]
    for a in range(rows+1):
        t=a/rows; c=c0+(c1-c0)*t; 
        for b in range(n):
            an=b/n*2*math.pi; k=(1-math.cos(an))/2; up=1 if math.sin(an)>=0 else -.6; y=5*th*c*(.2969*math.sqrt(k)-.126*k-.3516*k*k+.2843*k**3-.1036*k**4)*up; v.append((span*t,-(sweep*t+(k-.3)*c),dih*t+y))
    for a in range(rows):
        for b in range(n): x=a*n+b; y=a*n+(b+1)%n; f.append((x,x+n,y+n,y))
    f.append(tuple(rows*n+b for b in range(n))); f.append(tuple(reversed(range(n)))); o=obj(name,v,f,m)
    if uv:
        l=o.data.uv_layers.new(name='uv')
        for p in o.data.polygons:
            for i in p.loop_indices: q=o.data.vertices[o.data.loops[i].vertex_index].co; l.data[i].uv=(q.y*.55,q.x*.55)
    return o
def mirror(o):
    c=o.copy(); c.data=o.data.copy(); bpy.context.collection.objects.link(c); c.data.transform(Matrix.Scale(-1,4,(1,0,0))); c.data.flip_normals(); c.location.x*=-1
    if o.rotation_euler[1]: c.rotation_euler[1]*=-1
    if o.rotation_euler[2]: c.rotation_euler[2]*=-1
    return c
def rounded(w,h,r,n=10):
    p=[]
    for sx,sy,a0 in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for k in range(n+1): a=math.radians(a0+90*k/n); p.append((sx*(w/2-r)+r*math.cos(a),sy*(h/2-r)+r*math.sin(a)))
    return p
def prism(name,pts,x0,x1,y,z):
    # an outline in the side view, pushed along X
    n=len(pts); v=[(x0,y+a,z+b) for a,b in pts]+[(x1,y+a,z+b) for a,b in pts]; f=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(k,k+n,(k+1)%n+n,(k+1)%n) for k in range(n)]
    o=obj(name,v,f,None,False); bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
def cut(o,cs):
    for c in cs:
        m=o.modifiers.new('c','BOOLEAN'); m.operation='DIFFERENCE'; m.solver='EXACT'; m.object=c; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='c'); bpy.data.objects.remove(c)
WINDOWS=[4.75+.86*i for i in range(8)]; WY=.36; DOOR=(3.35,.86,1.78,.10)   # window rows (along), their height; door: along, width, height, middle's height
def jet(open_door=True,gear=True,cabin_shell=False):
    white=mat('white',(238,232,220),.28,0,.8); lv=livery(); metal=mat('metal',(214,216,220),.16,1); dark=mat('dark',(24,25,28),.5); rubber=mat('rubber',(20,20,21),.85); steel=mat('steel',(150,152,156),.35,1); glass=mat('glass',(10,14,18),.04,0,1); teal=mat('teal',(14,78,86),.28,0,.8); silk=mat('silk',(255,255,255),.3,0,.8); image(silk,S+'silk.png','uv'); trim=mat('trim',(190,186,176),.35,.2); rug=mat('rug',(255,255,255),.95); image(rug,S+'silk.png','uv')
    seg=96; zs=[17.2*(i/110)**1.35 for i in range(111)]; v=[];f=[]
    for z in zs:
        r,y=body(z)
        for k in range(seg): a=k/seg*2*math.pi; v.append((math.sin(a)*r,-z,y+math.cos(a)*r))
    for i in range(len(zs)-1):
        for k in range(seg): a=i*seg+k; b=i*seg+(k+1)%seg; f.append((a,a+seg,b+seg,b))
    f.append(tuple(range(seg))); f.append(tuple(reversed(range((len(zs)-1)*seg,len(zs)*seg)))); hull=obj('hull',v,f,lv)
    bpy.context.view_layer.objects.active=hull; bpy.ops.object.select_all(action='DESELECT'); hull.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    so=hull.modifiers.new('s','SOLIDIFY'); so.thickness=.07; so.offset=-1; bpy.ops.object.modifier_apply(modifier='s')
    cs=[prism('w',rounded(.40,.54,.17),-2,2,-z,WY) for z in WINDOWS]
    if open_door: cs.append(prism('d',rounded(DOOR[1],DOOR[2],.13),-2,0,-DOOR[0],DOOR[3]))
    # flight deck: side panes and the two in front
    cs.append(prism('p',[(-1.42,.30),(-1.96,.34),(-2.02,.62),(-1.72,.66),(-1.46,.52)],-2,2,0,0)); hull.data.materials.append(trim); cut(hull,cs)
    n=len([1]); 
    for p in hull.data.polygons:
        c=p.center; r,y=body(min(17.19,max(.01,-c.y))); q=math.hypot(c.x,c.z-y)
        if q<r-.012 and .2<-c.y<17: p.material_index=1
    for s in (1,-1):
        for z in WINDOWS:
            if False: continue
            r,y=body(z); x=math.sqrt(max(0,(r-.045)**2-(WY-y)**2)); pts=rounded(.42,.56,.18); vs=[]
            for a,b in pts: vs.append((s*math.sqrt(max(0,(r-.045)**2-(WY+b-y)**2)),-z+a,WY+b))
            vs.append((s*x,-z,WY)); k=len(pts); fs=[((i,(i+1)%k,k) if s>0 else ((i+1)%k,i,k)) for i in range(k)]; obj('pane',vs,fs,glass)
    # the front windows follow the nose: a skin a finger under the hull
    vs=[];fs=[];A=24;B=12
    for i in range(B+1):
        z=1.30+(2.1-1.30)*i/B; r,y=body(z)
        for k in range(A+1): a=math.radians(-80+160*k/A); vs.append((math.sin(a)*(r-.05),-z,y+math.cos(a)*(r-.05)))
    for i in range(B):
        for k in range(A): a=i*(A+1)+k; fs.append((a,a+A+1,a+A+2,a+1))
    obj('deck',vs,fs,glass)
    w=wing('wing',8.4,3.2,1.15,2.7,.115,.62,white); w.location=(0,-8.1,-.78); mirror(w); tip=wing('tip',1.25,1.13,.5,.8,.09,0,teal,24,8); tip.rotation_euler=(0,-math.radians(72),0); tip.location=(8.36,-10.78,-.17); mirror(tip)
    fair=lathe('fairing',[(.02,0),(.35,.35),(.55,.9),(.62,1.8),(.6,2.8),(.45,3.7),(.2,4.3),(.02,4.6)],teal,48); fair.data.transform(Matrix.Diagonal((2.1,1,.8,1))); fair.location=(0,-6.4,-.98)
    # engines
    e=lathe('nacelle',[(.43,.55),(.445,.2),(.47,.06),(.52,0),(.565,.05),(.605,.25),(.63,.8),(.61,1.6),(.52,2.3),(.42,2.75),(.38,2.72),(.44,2.2),(.46,1.4)],white,64); e.location=(1.98,-11.0,.58); mirror(e)
    lip=lathe('lip',[(.448,.16),(.468,.055),(.52,-.004),(.567,.045),(.596,.17)],metal,64); lip.location=(1.98,-11.0,.58); lip.data.transform(Matrix.Scale(1.004,4)); mirror(lip)
    disc=lathe('disc',[(.02,.62),(.46,.62)],dark,48); disc.location=e.location; mirror(disc); sp=lathe('spin',[(.004,.28),(.05,.31),(.10,.40),(.13,.56)],metal,32); sp.location=e.location; mirror(sp)
    vs=[];fs=[]
    for k in range(24):
        a=k/24*2*math.pi
        for r,tw,wd in ((.12,.95,.055),(.44,.45,.10)):
            for s in (-1,1): vs.append((math.sin(a+s*wd/ r*.5*math.cos(tw))*r,-(.50+s*wd*.5*math.sin(tw)),math.cos(a+s*wd/r*.5*math.cos(tw))*r))
        q=4*k; fs.append((q,q+1,q+3,q+2))
    fan=obj('fan',vs,fs,steel); fan.location=e.location; mirror(fan); ex=lathe('exh',[(.36,2.3),(.33,2.9),(.24,3.1)],steel,40); ex.location=e.location; mirror(ex); con=lathe('con',[(.2,2.5),(.17,2.9),(.02,3.35)],dark,32); con.location=e.location; mirror(con)
    py=wing('pylon',1.0,1.75,1.6,.1,.07,.05,white,28,6); py.location=(.95,-12.0,.52); mirror(py)
    fin=wing('fin',3.05,3.1,1.75,2.15,.085,0,silk,36,16,True); fin.rotation_euler=(0,-math.pi/2,0); fin.location=(0,-14.05,.72)
    do=wing('dorsal',.75,3.4,1.2,1.2,.04,0,teal,24,6); do.rotation_euler=(0,-math.pi/2,0); do.location=(0,-12.7,1.05)
    ht=wing('stab',3.0,1.55,.8,1.05,.085,.04,white,30,10); ht.location=(0,-16.1,3.74); mirror(ht); bul=lathe('bullet',[(.01,-.5),(.1,-.25),(.16,.2),(.16,1),(.1,1.6),(.01,2)],white,28); bul.location=(0,-15.6,3.76)
    # antennas, lights
    for z,h in ((5.2,.24),(7.6,.18)): a=wing('ant',h,.26,.12,.1,.06,0,white,12,3); a.rotation_euler=(0,-math.pi/2,0); a.location=(0,-z,1.31)
    if gear:
        for x,z,t in ((0,2.75,.26),(1.75,8.9,.36),(-1.75,8.9,.36)):
            g=-2.36; top=-1.1 if x==0 else -.85; rod('leg',(x,-z,top),(x,-z,g+t),.065,steel,20); rod('piston',(x,-z,g+t+.55),(x,-z,g+t),.045,metal,20); rod('axle',(x-.26,-z,g+t),(x+.26,-z,g+t),.04,steel); rod('brace',(x,-z-.75,top+.1),(x,-z-.05,g+t+.6),.03,steel)
            for s in (-1,1):
                ty=lathe('tyre',[(t*.55,-.075),(t*.62,-.095),(t*.88,-.095),(t*.98,-.06),(t,0),(t*.98,.06),(t*.88,.095),(t*.62,.095),(t*.55,.075)],rubber,44); ty.rotation_euler=(0,0,math.pi/2); ty.location=(x+s*.17,-z,g+t); hb=lathe('hub',[(.02,-.06),(t*.3,-.075),(t*.56,-.05),(t*.56,.05),(t*.3,.075),(.02,.06)],steel,32); hb.rotation_euler=(0,0,math.pi/2); hb.location=ty.location
            if x==0: box('bay',(.06,.95,.42),(.24,-z,-1.42),white,.01); box('bay',(.06,.95,.42),(-.24,-z,-1.42),white,.01)
    if open_door:
        y=-DOOR[0]; lampm=mat('warm',(255,214,160),.6,emit=(1,.62,.30),power=9); lin=mat('lining',(226,214,194),.6); wood=mat('wood',(96,58,34),.25,0,.6)
        # what one sees through the door: a small lit lobby
        box('lobby_floor',(1.5,1.2,.04),(-.33,y,-.80),rug,0); box('lobby_back',(.05,1.2,1.8),(.55,y,.15),lin,0); box('lobby_a',(1.35,.04,1.8),(-.12,y+.62,.1),wood,0); box('lobby_b',(1.35,.04,1.8),(-.12,y-.62,.1),wood,0); box('lobby_top',(1.1,1.2,.03),(-.05,y,.99),lampm,0)
        for i in range(3): box('panel',(.012,.42,1.45),(.518,y-.5+i*.5,.15),lin,.03)
        # airstair: seven steps, a rail on each side
        a=Vector((-1.12,y,-.80)); b=Vector((-3.15,y,-2.30)); n=7
        for i in range(n): t=(i+.5)/n; p=a.lerp(b,t); box('step',(.31,.74,.045),(p.x,p.y,p.z),trim,.012); box('tread',(.25,.66,.012),(p.x,p.y,p.z+.027),dark,.004)
        for s in (-.42,.42):
            d=Vector((0,s,0)); rod('string',a+d+Vector((.05,0,-.03)),b+d+Vector((-.05,0,-.05)),.055,white,12); rod('rail',a+d+Vector((-.05,0,.86)),b+d+Vector((0,0,.86)),.022,metal,16)
            for t in (.04,.36,.68,1.): p=a.lerp(b,t)+d; rod('post',p,p+Vector((0,0,.86)),.017,metal,12)
        box('sill',(.12,.9,.05),(-1.10,y,-.79),metal,.01)
def sky(elev,az,strength=1,sun=1.0,size=.6,dust=1.6):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; n=w.node_tree; t=n.nodes.new('ShaderNodeTexSky'); t.sky_type='MULTIPLE_SCATTERING'; t.sun_elevation=math.radians(elev); t.sun_rotation=math.radians(az); t.sun_size=math.radians(size); t.sun_intensity=sun
    for k,v in (('air_density',1.1),('aerosol_density',dust),('dust_density',dust),('ozone_density',1.2)):
        if hasattr(t,k): setattr(t,k,v)
    bg=n.nodes['Background']; n.links.new(t.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=strength; return t
def setup(w,h,spp,threads=4):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=spp; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.02; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.render.threads_mode='FIXED'; s.render.threads=threads
    try: s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception as e: print('no denoiser',e)
    s.view_settings.view_transform='AgX'; return s
def camera(p,at,fov,portrait=False):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=p; o.rotation_euler=(Vector(at)-Vector(p)).to_track_quat('-Z','Y').to_euler(); c.sensor_fit='VERTICAL'; c.angle=math.radians(fov); c.clip_start=.02; c.clip_end=5000; bpy.context.scene.camera=o; return o
