import sys; sys.path.insert(0,'.')
from jet import *
FLOOR=-.80; EYE=(-.36,-5.30,.44)
def bump(m,scale,strength,kind='noise',dist=.002):
    n=m.node_tree; b=n.nodes['Principled BSDF']; t=n.nodes.new('ShaderNodeTexNoise' if kind=='noise' else 'ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value=scale; c=n.nodes.new('ShaderNodeTexCoord'); n.links.new(c.outputs['Object'],t.inputs['Vector']); u=n.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=strength; u.inputs['Distance'].default_value=dist; n.links.new(t.outputs[0],u.inputs['Height']); n.links.new(u.outputs[0],b.inputs['Normal'])
def walnut(name='walnut',scale=(1,1,1)):
    m=mat(name,(92,54,32),.22,0,1); n=m.node_tree; b=n.nodes['Principled BSDF']; c=n.nodes.new('ShaderNodeTexCoord'); mp=n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(14,1.2,14); n.links.new(c.outputs['Object'],mp.inputs[0]); t=n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=3; t.inputs['Detail'].default_value=8; t.inputs['Distortion'].default_value=1.2; n.links.new(mp.outputs[0],t.inputs['Vector']); r=n.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.32; r.color_ramp.elements[0].color=(.028,.012,.006,1); r.color_ramp.elements[1].position=.7; r.color_ramp.elements[1].color=(.19,.085,.038,1); n.links.new(t.outputs[0],r.inputs[0]); n.links.new(r.outputs[0],b.inputs['Base Color']); return m
def soft(name,size,at,m,r=.06,rot=(0,0,0),puff=0):
    o=box(name,size,at,m,r,6,rot)
    if puff:
        # upholstery swells between its seams
        sub=o.modifiers.new('sb','SUBSURF'); sub.levels=sub.render_levels=1
    return o
def curve(name,pts,r,m,cyclic=True):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=5; sp=c.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u=cyclic
    for i,p in enumerate(pts): sp.points[i].co=(*p,1)
    sp.use_smooth=True; o=bpy.data.objects.new(name,c); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def cabin(glass=True):
    jet(open_door=False,gear=False)
    for n in ('hull','deck'):
        o=bpy.data.objects.get(n); bpy.data.objects.remove(o)
    for o in list(bpy.data.objects):
        if o.name.startswith(('pane','fairing','dorsal','fin','ant')): bpy.data.objects.remove(o)
    # inside, the wings end at the wall
    import bmesh
    for o in bpy.data.objects:
        if o.name.startswith('wing'):
            b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[q for q in b.verts if abs(q.co.x)<1.3],context='VERTS'); b.to_mesh(o.data); b.free()
    cream=mat('cream',(236,226,208),.55); bump(cream,220,.12); leather=mat('leather',(222,203,174),.42,0,.12); bump(leather,260,.35,'v',.0012); wood=walnut(); brass=mat('brass',(212,165,82),.22,1); carpet=mat('carpet',(58,40,34),.95); bump(carpet,500,.6,dist=.004); silk=bpy.data.materials['silk'].copy(); silk.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value=0; silk.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.7
    R=1.24; z0,z1=3.9,11.8; A=72; v=[];f=[]
    # the lining: a tube, thick, with the windows cut out
    rows=40
    for t,rr in ((0,R),(1,R+.11)):
        for i in range(rows+1):
            for k in range(A): a=k/A*2*math.pi; v.append((math.sin(a)*rr,-(z0+(z1-z0)*i/rows),math.cos(a)*rr))
    n=(rows+1)*A
    for i in range(rows):
        for k in range(A): a=i*A+k; b=i*A+(k+1)%A; f.append((a,b,b+A,a+A)); f.append((n+a,n+a+A,n+b+A,n+b))
    for k in range(A): b=(k+1)%A; f.append((k,n+k,n+b,b)); q=rows*A; f.append((q+k,q+b,n+q+b,n+q+k))
    lin=obj('lining',v,f,cream); cs=[prism('w',rounded(.37,.50,.165,14),-2,2,-z,WY) for z in WINDOWS]; cut(lin,cs); lin.data.materials.clear(); lin.data.materials.append(cream)
    for z in WINDOWS:
        for s in (-1,1):
            pts=[(s*math.sqrt(R*R-(WY+b)**2)-s*.004,-z+a,WY+b) for a,b in rounded(.415,.545,.185,14)]; curve('bezel',pts,.017,cream); pts=[(s*math.sqrt((R+.05)**2-(WY+b)**2),-z+a,WY+b) for a,b in rounded(.372,.502,.165,14)]; curve('ring',pts,.006,brass)
    box('floor',(2.2,8,.04),(0,-7.8,FLOOR),carpet,0); rugm=mat('rugm',(255,255,255),.95); image(rugm,S+'rug.png','uv'); bump(rugm,420,.5,dist=.003)
    L0=obj('runner',[(-.02,-4.2,FLOOR+.028),(.62,-4.2,FLOOR+.028),(.62,-10.6,FLOOR+.028),(-.02,-10.6,FLOOR+.028)],[(3,2,1,0)],rugm,False,[(0,0),(0,1),(7,1),(7,0)])
    for s in (-1,1):
        # side ledge with a walnut top, a panel under it, a line of light over the windows
        box('ledge',(.20,7.8,.035),(s*1.10,-7.8,-.10),wood,.012); box('under',(.06,7.8,.68),(s*1.12,-7.8,-.46),cream,.02); curve('inlay',[(s*1.0,-3.95,-.118),(s*1.0,-11.7,-.118)],.005,brass,False)
        lm=mat('cove'+str(s),(255,220,175),.5,emit=(1,.70,.42),power=5.5); box('cove',(.03,7.6,.018),(s*.80,-7.8,.925),lm,0); box('shelf',(.30,7.8,.03),(s*.80,-7.8,.895),cream,.012,rot=(0,s*.42,0))
    for z in (5.3,7.1,8.9):
        for s in (-1,1):
            c=(s*.62,-z,1.052); bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=.032,depth=.02,location=c); o=bpy.context.object; o.data.materials.append(brass); e=mat('spot',(255,230,190),.5,emit=(1,.78,.5),power=16); bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.021,depth=.004,location=(c[0],c[1],c[2]-.012)); bpy.context.object.data.materials.append(e)
    def seat(x,z,back):
        # back=1: it faces the nose side is behind it, i.e. the sitter looks aft
        d=back; y=-z; soft('base',(.60,.56,.20),(x,y,FLOOR+.24),leather,.05); soft('cushion',(.55,.56,.16),(x,y-d*.02,FLOOR+.41),leather,.07,puff=1)
        a=d*math.radians(-16); by=y+d*.33; 
        soft('back',(.56,.17,.66),(x,by,FLOOR+.78),leather,.075,(a,0,0),1); soft('head',(.40,.15,.24),(x,by+d*.115,FLOOR+1.20),leather,.07,(a,0,0),1)
        h=soft('cloth',(.33,.165,.25),(x,by+d*.112,FLOOR+1.215),silk,.075,(a,0,0),0); l=h.data.uv_layers.new(name='uv')
        for p in h.data.polygons:
            for i in p.loop_indices: q=h.data.vertices[h.data.loops[i].vertex_index].co; l.data[i].uv=(q.x*2.4+.5,q.z*2.4+.5)
        for s in (-1,1): soft('arm',(.085,.52,.09),(x+s*.315,y+d*.03,FLOOR+.62),leather,.035); soft('side',(.05,.50,.30),(x+s*.315,y+d*.03,FLOOR+.45),wood,.018)
        for k in (-.13,.13): curve('seam',[(x+k,y-d*.29,FLOOR+.475),(x+k,y-d*.1,FLOOR+.503),(x+k,y+d*.15,FLOOR+.503)],.0022,brass,False)
    seat(-.63,7.02,-1); seat(.63,7.02,-1); seat(.63,5.2,1); seat(-.63,8.9,1); seat(.63,8.9,1); 
    # pillow on the seat across
    p=soft('pillow',(.36,.13,.34),(-.60,-6.93,FLOOR+.67),silk,.06,(math.radians(-24),0,math.radians(8)),1); l=p.data.uv_layers.new(name='uv')
    for q in p.data.polygons:
        for i in q.loop_indices: c=p.data.vertices[p.data.loops[i].vertex_index].co; l.data[i].uv=(c.x*2.6+.5,c.z*2.6+.5)
    # table with the ticket and a bowl of tea
    tz=6.12; ty=FLOOR+.70; box('table',(.58,.50,.028),(-.70,-tz,ty),wood,.012,4); curve('edge',[(-.985,-tz+.245,ty),(-.415,-tz+.245,ty),(-.415,-tz-.245,ty),(-.985,-tz-.245,ty)],.004,brass)
    tk=mat('ticket',(255,255,255),.6); image(tk,S+'ticket.png','uv'); w,h=.215,.0903; c=math.cos(math.radians(158)); sn=math.sin(math.radians(158)); at=(-.60,-tz+.055); co=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
    obj('ticket',[(at[0]+a*c-b*sn,at[1]+a*sn+b*c,ty+.0165) for a,b in co],[(0,1,2,3)],tk,False,[(0,0),(1,0),(1,1),(0,1)])
    blue=mat('blue',(20,48,140),.08,0,1); wh=mat('china',(246,242,232),.12,0,1); cup=lathe('cup',[(.0,0),(.022,0),(.024,.006),(.040,.022),(.050,.044),(.054,.058),(.0515,.058),(.047,.044),(.036,.022),(.0,.010)],blue,56); cup.rotation_euler=(-math.pi/2,0,0); cup.location=(-.88,-tz-.10,ty+.014); 
    tea=mat('tea',(150,82,20),.03,0,1); bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.0475,depth=.002,location=(-.88,-tz-.10,ty+.014+.043)); bpy.context.object.data.materials.append(tea); sc=lathe('saucer',[(.0,0),(.05,0),(.078,.010),(.0785,.013),(.05,.004),(.0,.004)],wh,56); sc.rotation_euler=(-math.pi/2,0,0); sc.location=(-.88,-tz-.10,ty+.0125)
    # partition behind the seats
    box('wall',(2.7,.05,2.7),(0,-11.3,0),wood,0); soft('panel',(.5,.03,1.25),(-.62,-11.27,.08),leather,.05); soft('panel',(.5,.03,1.25),(.62,-11.27,.08),leather,.05)
def world(elev,az,strength): sky(elev,az,strength)
SPAN=(150,-50,45)  # degrees wide, lowest, highest
def pano(w):
    c=bpy.data.cameras.new('p'); o=bpy.data.objects.new('p',c); bpy.context.collection.objects.link(o); c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; c.longitude_min=-math.radians(SPAN[0]/2); c.longitude_max=math.radians(SPAN[0]/2); c.latitude_min=math.radians(SPAN[1]); c.latitude_max=math.radians(SPAN[2]); c.clip_start=.01
    o.location=EYE; o.rotation_euler=Vector((-.71,-.71,0)).to_track_quat('-Z','Z').to_euler(); o.matrix_world=Matrix.Translation(EYE)@Vector((-.71,-.71,0)).to_track_quat('-Z','Y').to_matrix().to_4x4(); bpy.context.scene.camera=o; return round(w*(SPAN[2]-SPAN[1])/SPAN[0])
if __name__=='__main__':
    import time; w=int(sys.argv[1]); spp=int(sys.argv[2]); reset(); cabin(); sky(10,300,.17)
    h=pano(w); s=setup(w,h,spp,int(sys.argv[4]) if len(sys.argv)>4 else 4); s.render.film_transparent=True; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=1.25; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.color_depth='16'
    t=time.time(); s.render.filepath=S+sys.argv[3]; bpy.ops.render.render(write_still=True); print('time',time.time()-t,w,h)
