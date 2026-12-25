# bake.py SIZE SPP : the aeroplane as one mesh with its light worked in, by the low sun on the apron and above the clouds; and the light on the ground
import sys; sys.path.insert(0,'.')
from jet import *
import time,json,struct,bmesh
SIZE=int(sys.argv[1]); SPP=int(sys.argv[2]); T=int(sys.argv[3]); t0=time.time(); reset(); jet()
# which surfaces shine, and how: 0 dull, 1 paint, 2 metal, 3 glass, 4 gives light itself
KIND={'white':1,'livery':1,'teal':1,'silk':1,'metal':2,'steel':2,'glass':3,'warm':4}
hull=bpy.data.objects['hull']; b=bmesh.new(); b.from_mesh(hull.data)
def r(p): z=min(17.19,max(.01,-p.y)); rr,y=body(z); return rr-math.hypot(p.x,p.z-y)
bmesh.ops.delete(b,geom=[f for f in b.faces if all(r(v.co)>.055 for v in f.verts)],context='FACES'); b.to_mesh(hull.data); b.free()
con=mat('concrete',(178,172,162),.85); bpy.ops.mesh.primitive_plane_add(size=400,location=(0,-8,-2.365)); ground=bpy.context.object; ground.data.materials.append(con)
G=(-13,13,-22,6) # patch of ground: x0,x1,y0,y1
patch=obj('patch',[(G[0],G[2],-2.36),(G[1],G[2],-2.36),(G[1],G[3],-2.36),(G[0],G[3],-2.36)],[(0,1,2,3)],con,False,[(0,0),(1,0),(1,1),(0,1)])
bpy.ops.object.select_all(action='DESELECT'); objs=[o for o in bpy.data.objects if o.type in('MESH','CURVE') and o not in (ground,patch)]
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active=hull; bpy.ops.object.convert(target='MESH')
# the livery and the wood are painted by place, so places must survive the join: hull stays where it is
for o in objs:
    if not o.data.uv_layers.get('uv'): o.data.uv_layers.new(name='uv')
    o.data.uv_layers.active=o.data.uv_layers['uv']
for o in objs:
    if o.name.split('.')[0] in ('fin','dorsal','stab','wing','tip','pylon','ant','bullet','fairing'):
        b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(o.data); b.free()
for o in objs:
    at=o.data.attributes.new('ground','INT','FACE'); v=1 if o.name.split('.')[0] in ('leg','piston','axle','brace','tyre','hub','bay','step','tread','string','rail','post','sill','lobby_floor','lobby_back','lobby_a','lobby_b','lobby_top','panel') else 0; at.data.foreach_set('value',[v]*len(o.data.polygons))
bpy.ops.object.join(); J=bpy.context.object; me=J.data;
for i,m in enumerate(me.materials):
    if m is None: me.materials[i]=bpy.data.materials['trim']
print('faces',len(me.polygons))
u=me.uv_layers.new(name='sheet'); me.uv_layers.active=u; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.001,area_weight=.3,correct_aspect=False,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.001,rotate=True,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('uv',round(time.time()-t0))
s=setup(64,64,SPP,T); s.cycles.use_denoising=False; s.render.bake.margin=6; s.render.bake.use_clear=True
def bake(o,name,size,color=True):
    im=bpy.data.images.new(name,size,size,alpha=False,float_buffer=True); 
    for m in o.data.materials:
        n=m.node_tree; t=n.nodes.new('ShaderNodeTexImage'); t.image=im; n.nodes.active=t
        for q in n.nodes: q.select=q==t
        if color is not None and m.name in('metal','steel'): pass
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; k={'DIRECT','INDIRECT'}|({'COLOR'} if color else set()); bpy.ops.object.bake(type='DIFFUSE',pass_filter=k,margin=6); 
    a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); np.save(S+name+'.npy',a.reshape(size,size,4)[::-1,:,:3].astype(np.float16)); print(name,round(time.time()-t0),flush=True)
def normals(name,size):
    pass
# mesh for the page
tri=me; me.calc_loop_triangles(); P=np.array([v.co for v in me.vertices]); uv=np.empty(len(me.loops)*2,np.float32); u=me.uv_layers['sheet']; u.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); cn=np.empty(len(me.loops)*3,np.float32); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3); vi=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi)
kinds=np.array([KIND.get(m.name.split('.')[0],0) for m in me.materials]); lp=[];lk=[]
for t in me.loop_triangles: lp+=list(t.loops); lk+=[kinds[t.material_index]]*3
lp=np.array(lp); lk=np.array(lk); rec=np.concatenate([np.round(P[vi[lp]]*2000),np.round(cn[lp]*127),np.round(uv[lp]*65535),lk[:,None]],1).astype(np.int64); q,inv=np.unique(rec,axis=0,return_inverse=True); print('corners',len(lp),'points',len(q),'triangles',len(lp)//3)
gr=np.empty(len(me.polygons),np.int32); me.attributes['ground'].data.foreach_get('value',gr); tg=np.array([gr[t.polygon_index] for t in me.loop_triangles]); np.savez(S+('mesh2.npz' if len(sys.argv)>4 else 'mesh.npz'),q=q,i=inv.reshape(-1),g=tg)
if len(sys.argv)>4 and sys.argv[4]=='mesh': sys.exit()

def tint(o,name,size):
    im=bpy.data.images.new(name,size,size,alpha=False,float_buffer=True)
    for m in o.data.materials:
        n=m.node_tree; t=n.nodes.new('ShaderNodeTexImage'); t.image=im; n.nodes.active=t
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; s.cycles.samples=4; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=8); s.cycles.samples=SPP
    a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); np.save(S+name+'.npy',a.reshape(size,size,4)[::-1,:,:3].astype(np.float16)); print(name,round(time.time()-t0),flush=True)
def around(name,z):
    # what the paint mirrors: everything but the aeroplane itself
    J.hide_render=True; c=bpy.data.cameras.new('p'); o=bpy.data.objects.new('p',c); bpy.context.collection.objects.link(o); c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; o.location=(-3,-8,z); o.rotation_euler=(math.pi/2,0,0); s.camera if False else None; bpy.context.scene.camera=o
    s.render.resolution_x=1024; s.render.resolution_y=512; s.cycles.samples=32; s.render.image_settings.file_format='OPEN_EXR'; s.view_settings.view_transform='Raw'; s.render.filepath=S+name+'.exr'; bpy.ops.render.render(write_still=True); J.hide_render=False; s.cycles.samples=SPP
    i=bpy.data.images.load(S+name+'.exr'); i.colorspace_settings.name='Non-Color'; a=np.empty(1024*512*4,np.float32); i.pixels.foreach_get(a); np.save(S+name+'.npy',a.reshape(512,1024,4)[::-1,:,:3]); print(name,round(time.time()-t0),flush=True)
EVE=len(sys.argv)>4 and sys.argv[4]=='eve'
if EVE: t=sky(13,295,.12)
else:
    t=sky(13,295,.12); tint(J,'jet-color',SIZE*2); around('around-day',-.5); bake(patch,'ground',1024 if SIZE>1000 else 256,False); bake(J,'jet-day',SIZE,False)
patch.hide_render=True; con.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.62,.40,.36,1); ground.location.z=-40; ground.scale=(6,6,1)
t.sun_elevation=math.radians(6.6); t.sun_rotation=math.radians(20); t.sun_intensity=1.6; bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value=.2; bake(J,'jet-eve',SIZE,False)
