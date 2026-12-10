"""Rebuild the museum's Ryuo IV from its original mesh and the ROG gallery print.

Reproduce from the repository root using Blender 5.3:
    python3 scripts/model/power_cooler.py
    blender -b --factory-startup --python-exit-code 1 \
        --python scripts/model/blender/ryuo_cooler.py -- work/model-bases/miku-ryuo.glb

The original ROG portrait is fetched from the official CDN when the local
reference is absent. Its texture and the editable hose curves are in the .blend.
"""
import json
import math
import struct
import sys
from pathlib import Path
from urllib.request import urlretrieve

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import interpolate_bezier

ROOT = Path(__file__).resolve().parents[3]
TEMP = ROOT / "work/blender-dec10/ryuo"
TEMP.mkdir(parents=True, exist_ok=True)
BASE = Path(sys.argv[sys.argv.index("--") + 1])
BLEND = ROOT / "artwork/blender/rog-miku-ryuo.blend"
OUTPUT = ROOT / "public/models/miku-ryuo.glb"
ART = ROOT / "work/power-cooler/ryuo5.png"
PORTRAIT = "https://dlcdnwebimgs.asus.com/gain/846912AC-3B3B-4FF2-9901-8FC5D8E055B8"
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(BASE))
scene = bpy.context.scene
scene.frame_set(0)
root = next(o for o in scene.objects if o.parent is None)
offset = Vector((-4.0, -6.2, .4))
groups = {}


def group(name):
    if name not in groups:
        collection = bpy.data.collections.new(name)
        scene.collection.children.link(collection)
        groups[name] = collection
    return groups[name]


def move(obj, name):
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    group(name).objects.link(obj)


def vec(p):
    x, y, z = p
    return Vector((x, -z, y))


def material(name, rgb, metal, rough):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    return mat


aqua = material("Satin anodised mint | frame", (.12, .55, .53), .47, .29)
aqua_dark = material("Machined jade | reveal", (.026, .19, .19), .41, .3)
gun = material("Black nickel | collars", (.045, .053, .061), .72, .30)
nylon = material("Slate injection moulding", (.023, .028, .035), .13, .42)
rubber = material("Graphite rubber bellows", (.012, .015, .019), .02, .57)
well = material("Deep graphite | vent interior", (.016, .022, .026), .22, .53)
metal = material("Steel | spring and cut edges", (.12, .14, .15), .79, .29)
liner = material("Smoked OLED glass lip", (.009, .013, .018), .32, .19)
sleeve = material("Jade woven PET | bias twill", (.12, .45, .41), .07, .61)
side_print = material("ROG × Hatsune Miku | pump side print", (.09, .23, .22), .13, .34)

PUMP = "02 • AMOLED and removable cover"
TUBE = "03 • Tubing and swivels"
BRACKET = "04 • Pump and retention hardware"
RAD = "01 • 394 mm radiator and fan train"


def design_object(name, data, coll):
    ob = bpy.data.objects.new(name, data)
    group(coll).objects.link(ob)
    ob.parent = root
    ob.location = offset
    return ob


def geometry(name, points, faces, mat, coll):
    data = bpy.data.meshes.new(name)
    data.from_pydata([vec(p) for p in points], [], faces)
    data.materials.append(mat)
    data.update()
    return design_object(name, data, coll)


def normals(ob):
    mesh = bmesh.new()
    mesh.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    mesh.to_mesh(ob.data)
    mesh.free()


def bevel(obj, width, segments=3):
    edge = obj.modifiers.new("Machined edge radius", 'BEVEL')
    edge.width = width
    edge.segments = segments
    edge.harden_normals = True
    weighted = obj.modifiers.new("Face-weighted normals", 'WEIGHTED_NORMAL')
    weighted.keep_sharp = True


def rounded_loop(x0, z0, x1, z1, radii):
    points = []
    for (x, z, start), r in zip([(x1,z1,0),(x0,z1,90),(x0,z0,180),(x1,z0,270)], radii):
        cx = x-r if x == x1 else x+r
        cz = z-r if z == z1 else z+r
        for j in range(11):
            a = math.radians(start + 90*j/10)
            points.append((cx+r*math.cos(a),cz+r*math.sin(a)))
    return points


def extrusion(name, outline, lo, hi, mat, coll, width, aperture=None):
    n = len(outline)
    xyz = [(x,y,z) for y in (lo,hi) for x,z in outline]
    faces = [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    if aperture is None:
        faces += [tuple(reversed(range(n))),tuple(n+i for i in range(n))]
    else:
        xyz += [(x,y,z) for y in (lo,hi) for x,z in aperture]
        for i in range(n):
            j = (i+1)%n
            faces += [(2*n+i,3*n+i,3*n+j,2*n+j),(i,2*n+i,2*n+j,j),
                      (n+i,n+j,3*n+j,3*n+i)]
    ob = geometry(name,xyz,faces,mat,coll)
    normals(ob)
    bevel(ob,width)
    return ob


def bar(name, a, b, narrow, tall, material, collection, radius):
    center_a, center_b = Vector(a), Vector(b)
    axis = (center_b-center_a).normalized()
    across = axis.cross(Vector((0,1,0)))
    if across.length < .01:
        across = axis.cross(Vector((0,0,1)))
    across.normalize()
    up = axis.cross(across).normalized()
    xyz = [p + s*across*narrow/2 + t*up*tall/2
           for p in (center_a,center_b) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
    faces = [(0,1,2,3),(4,7,6,5)] + [(i,4+i,4+(i+1)%4,(i+1)%4) for i in range(4)]
    ob = geometry(name,xyz,faces,material,collection)
    normals(ob)
    bevel(ob,radius)
    return ob


def lathe(name, origin, axis, profile, mats, coll, sides=40, *, hollow=False):
    # Profile entries give axial height, radius and the material of the next band.
    axis = Vector(axis).normalized()
    a = axis.cross(Vector((1,0,0)))
    if a.length < .1:
        a = axis.cross(Vector((0,1,0)))
    a.normalize()
    b = axis.cross(a)
    xyz = [Vector(origin)+h*axis+r*(math.cos(TAU*i/sides)*a+math.sin(TAU*i/sides)*b)
           for h,r,_ in profile for i in range(sides)]
    faces = [tuple(reversed(range(sides)))]
    for k in range(len(profile)-1):
        for i in range(sides):
            j = (i+1)%sides
            faces.append((k*sides+i,k*sides+j,(k+1)*sides+j,(k+1)*sides+i))
    faces.append(tuple((len(profile)-1)*sides+i for i in range(sides)))
    if hollow:
        # Keep the side bands and connect first and last rings across the
        # underside. An end cap here would hide the impeller or fastener.
        faces = faces[1:-1]
        last = (len(profile) - 1) * sides
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((last + i, last + j, j, i))
    ob = geometry(name,xyz,faces,mats[0],coll)
    for mat in mats[1:]:
        ob.data.materials.append(mat)
    bands = list(ob.data.polygons)
    first_band = 0 if hollow else 1
    for k, (height, _, material_index) in enumerate(profile[:-1]):
        start = first_band + k * sides
        for face in bands[start : start + sides]:
            face.material_index = material_index
            face.use_smooth = abs(profile[k + 1][0] - height) > 0.04
    return ob


def stock_curve(name, points, radius, mat, coll):
    curve = bpy.data.curves.new(name,'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 12
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for q,p in zip(spline.points,points):
        q.co = (*vec(p),1)
    curve.materials.append(mat)
    return design_object(name,curve,coll)


original_parts = set(scene.objects)
for ob in list(scene.objects):
    if ob.name in {"Paired sleeved coolant lines","Turquoise braid","Compression collars"}:
        bpy.data.objects.remove(ob,do_unlink=True)
    elif ob.name.startswith("Curved 6.67"):
        # Preserve the original CN wrap's UVs, silhouette and portrait composition.
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        faces = [f for f in bm.faces if not ob.material_slots[f.material_index].name.startswith("CN preset")]
        bmesh.ops.delete(bm,geom=faces,context='FACES')
        bm.to_mesh(ob.data)
        bm.free()
        move(ob,PUMP)
    elif ob.name.startswith("Pump, cold plate"):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        remove = {"Raw copper","Graphite polymer","Sockets","Black chrome"}
        old_body = [f for f in bm.faces if ob.material_slots[f.material_index].name in remove]
        bmesh.ops.delete(bm,geom=old_body,context='FACES')
        bm.to_mesh(ob.data)
        bm.free()
        ob.name = "Cold plate • engraving and flush screws"
        move(ob,BRACKET)
    elif ob != root:
        move(ob,BRACKET if "Pump" in ob.name else RAD)

# The front plate and lining follow the changing screen radius. Its polishing
# line ends at the return, where the screen lifts clear of the rear carrier.
cx, cz = 110, 33.55
front = [(-1.4,46.7),(1,50.55),(3.2,51.15),(110,51.15)]
front += [(cx+17.6*math.sin(t*math.pi/54),cz+17.6*math.cos(t*math.pi/54)) for t in range(1,28)]
front += [(127.6,-3.2)]
back = [(x-2.9*max(0,(x-110)/17.6),z-2.9*max(0,min(1,(z-cz)/17.6))) for x,z in front]
extrusion("OLED • curved backing glass",front+list(reversed(back)),-117.1,-22.9,liner,PUMP,.32)
for tag, lo, hi in (("upper",-23.6,-18.3),("lower",-121.7,-116.4)):
    # Through openings, round corners and a bevel remain editable in Blender.
    rim = rounded_loop(-2.5,-12.5,129,52.3,(18.7,6,6.5,8))
    opening = rounded_loop(4.2,-6.4,122.7,45.8,(12.4,3,3.5,4))
    extrusion("OLED • "+tag+" open rail",rim,lo,hi,aqua,PUMP,1.15,opening)

# Rear cover and left end. A real recess and braces read in silhouette at the rail.
rear_frame = rounded_loop(3,-9.0,125,-5.5,(1.1,1.1,1.1,1.1))
extrusion("OLED • rear carrier",rear_frame,-114.6,-25.4,well,PUMP,.65)
plenum = rounded_loop(3.5,-12.1,28,-6,(2.2,2.2,2.2,2.2))
extrusion("Back cover • cable inlet",plenum,-115,-24.7,nylon,PUMP,.8)
for i in range(15):
    y = -103+i*4.65
    bar("Back cover • grille", (5.5,y,-12.45),(25.6,y,-12.45),.85,1.65,well,PUMP,.33)
for x in (29.2,109):
    # Standoffs separate the screen enclosure from the demountable pump.
    lathe("Rear carrier • isolation mount",(x,-70,-7),(0,0,-1),
          [(0,6.2,0),(1.8,7.2,1),(3.3,7.2,0),(4.8,5.8,0),(8,5.8,0)],
          [rubber,gun],PUMP,32)
endcap = rounded_loop(-1.25,-8,4.6,48,(2,2,2,2))
extrusion("OLED • enamelled end cap",endcap,-116.6,-23.4,nylon,PUMP,.65)
inner = rounded_loop(3,-7.2,125.4,47,(13,2.8,3.1,4.8))
for tag, y in (("intake",-31.4),("exhaust",-108.6)):
    extrusion("OLED • "+tag+" plenum",inner,y-.85,y+.85,well,PUMP,.38)
    sign = 1 if tag == "intake" else -1
    for i in range(19):
        x = 9.2+i*5.65
        bar(tag+" • louvre %02d"%(i+1),(x,y+1.8*sign,-4.4),(x+4.9,y+1.8*sign,42.5),
            1.25,2.3,nylon,PUMP,.35)
    for i,(a,b) in enumerate([((2.5,-6),(25.3,45.8)),((53,-6),(31.7,45.8)),
                               ((91,-6),(117,45.8))]):
        bar(tag+" • moulded diagonal %d"%(i+1),(a[0],y+4.9*sign,a[1]),(b[0],y+4.9*sign,b[1]),
            3.4,4.1,gun,PUMP,.65)
for y in (-25.55,-114.45):
    stock_curve("OLED • edge gasket", [(x,y,z-.4) for x,z in front], .53,nylon,PUMP)

# The photographed copper contact has flats across a rounded perimeter and
# sits on a circular black pump flange. Preserve the original screws and etch.
def xy_plate(name,outline,lo,hi,mat):
    pts=[(x,y,z) for z in (lo,hi) for x,y in outline]
    n=len(outline)
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    ob=geometry(name,pts,faces,mat,BRACKET)
    normals(ob)
    bevel(ob,.47)
    return ob


copper = bpy.data.materials["Raw copper"]
footprint = rounded_loop(29.7,-101.1,94.3,-38.9,(12,12,12,12))
xy_plate("Cold plate • brushed copper",footprint,-66,-63.6,copper)
lathe("Pump • cold plate flange",(62,-70,-63.7),(0,0,1),
      [(-.6,33.1,0),(.05,35.1,0),(1.4,36.2,0),(3.1,36.2,1),(3.7,35.3,1),
       (4.7,35.3,0),(5.5,36.4,0),(7.1,36.4,0),(8.3,34.6,0)], [nylon,gun],BRACKET,96)
pump_body = rounded_loop(24,-107,100,-33,(9,9,9,9))
xy_plate("Pump • cast housing",pump_body,-56.1,-10.8,nylon)
pump_foot = rounded_loop(27,-104,97,-36,(10,10,10,10))
xy_plate("Pump • parting line",pump_foot,-57.5,-54.3,gun)
for s in (-1,1):
    for i in range(12):
        x=37.8+i*4.4
        bar("Pump • fluted side vent",(x,-70+s*37.5,-46.4),(x+2,-70+s*37.5,-21.2),
            1.65,2.65,gun,BRACKET,.44)
    for i in range(10):
        y=-89.8+i*4.4
        bar("Pump • cooling fins",(62+s*38,y,-46.0),(62+s*38,y+1.5,-20.5),
            1.6,2.1,gun,BRACKET,.4)
for x,y in ((23,-109),(101,-109),(23,-31),(101,-31)):
    # The four swept ears join the annular flange to the spring mounts.
    vx,vy=(x-62)/39,(y+70)/39
    arm = [(62+vx*17-vy*7,-70+vy*17+vx*7),
           (62+vx*27-vy*6,-70+vy*27+vx*6),
           (x-vy*3.75,y+vx*3.75),(x+vx*3.5,y+vy*3.5),
           (x+vy*3.75,y-vx*3.75),(62+vx*27+vy*6,-70+vy*27-vx*6),
           (62+vx*17+vy*7,-70+vy*17-vx*7)]
    xy_plate("Retention plate • formed ear",arm,-63.2,-60.4,gun)
# Distinct spring seats, spring wire, stem, and thumb heads on the pump bracket.
for i,(x,y) in enumerate(((23,-109),(101,-109),(23,-31),(101,-31)),1):
    at=(x,y,-64)
    lathe("Clamp %d • shoulder, stem and head"%i,at,(0,0,1),
          [(-1.4,3.2,0),(-.9,4.25,1),(.9,4.25,0),(1.4,2.25,1),(12.8,2.25,0),
           (12.8,4.1,0),(13.6,4.7,0),(16.2,4.7,0),(16.9,3.95,0)],
          [gun,metal],BRACKET,36)
    lathe("Clamp %d • captive hex socket"%i,(x,y,-65.4),(0,0,-1),
          [(0,3.15,0),(.27,2.88,0),(.30,1.28,1),(.32,1.19,1)],
          [gun,well],BRACKET,6)
    wire = [(x+3.10*math.cos(t),y+3.10*math.sin(t),-62+10*t/(TAU*4.2))
            for t in np.linspace(0,TAU*4.2,88)]
    stock_curve("Clamp %d • helical spring"%i,wire,.60,metal,BRACKET)

# The side graphic in ROG's gallery is a photographed print. Rectify only this
# face to a texture. The wrap on the AMOLED remains the original two-character art.
def packed_texture(name, array, colorspace='sRGB'):
    rows, cols, _ = array.shape
    img = bpy.data.images.new(name,width=cols,height=rows,alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.ascontiguousarray(array,dtype=np.float32).ravel())
    img.filepath_raw = str(TEMP/(name+".png"))
    img.file_format = 'PNG'
    img.save()
    img.pack()
    return img


def connect_image(mat,img,socket):
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = 'Linear'
    mat.node_tree.links.new(tex.outputs["Color"],socket)


if not ART.exists():
    ART = TEMP / "ROG-side.png"
    if not ART.exists():
        urlretrieve(PORTRAIT,ART)
src = bpy.data.images.load(str(ART))
w,h = src.size
pixels = np.zeros(w*h*4,dtype=np.float32)
pixels[:] = src.pixels[:]
pixels = pixels.reshape((h,w,4))
u,v = np.meshgrid((np.arange(256)+.5)/256,(np.arange(768)+.5)/768)
# Pixel coordinates measured on a 700-pixel square, listed from the lower edge.
s = (1-u)*(1-v)*123 + u*(1-v)*205 + (1-u)*v*119 + u*v*204
t = (1-u)*(1-v)*402 + u*(1-v)*419 + (1-u)*v*94 + u*v*87
px = np.clip((s*w/700).astype(int),0,w-1)
py = np.clip(((700-t)*h/700).astype(int),0,h-1)
tile = pixels[py,px].copy()
tile[:,:,3] = 1
portrait = packed_texture("Pump side | official Miku enamel",tile)
bpy.data.images.remove(src)
connect_image(side_print,portrait,side_print.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
ob = geometry("Miku • enamel portrait on left return",
              [(-1.32,-115,-5),(-1.32,-115,44),(-1.32,-25,44),(-1.32,-25,-5)],
              [(0,1,2,3)],side_print,PUMP)
uv = ob.data.uv_layers.new(name="Print")
for loop,coord in zip(uv.data,((0,0),(1,0),(1,1),(0,1))):
    loop.uv = coord

# Opposing bundles of yarn weave over one another. Physical-length UVs keep the
# textile scale steady all the way around both bends.
u,v = np.meshgrid(np.arange(192)/192,np.arange(192)/192)
p,q = (u+v)*6,(u-v)*6
def fibre(k):
    phase = np.pi*k
    return np.maximum(0,1-(np.sin(phase)/.92)**2)**.65
wp,wq = fibre(p),fibre(q)
crossing = (np.round(p).astype(int)+np.round(q).astype(int))%2
height = np.where(crossing,wp+.52*wq*(1-wp),wq+.52*wp*(1-wq))
yarn = (np.where(crossing,np.cos(TAU*p*3.0),np.cos(TAU*q*3.0))*.05)
grain = height*.82 + yarn
rgba = np.ones((192,192,4))
for i,(base,delta) in enumerate(((.045,.14),(.22,.21),(.21,.20))):
    rgba[:,:,i] = np.clip(base+delta*grain,0,1)
fabric = packed_texture("Turquoise sleeve | woven colour",rgba)
connect_image(sleeve,fabric,sleeve.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
dx = (np.roll(height,-1,axis=1)-np.roll(height,1,axis=1))*.65
dy = (np.roll(height,-1,axis=0)-np.roll(height,1,axis=0))*.65
length = np.sqrt(dx*dx+dy*dy+1)
rgba[:,:,:3] = np.stack((.5-.5*dx/length,.5-.5*dy/length,.5+.5/length),axis=2)
normal_image = packed_texture("Turquoise sleeve | thread normals",rgba,'Non-Color')
normal = sleeve.node_tree.nodes.new("ShaderNodeNormalMap")
normal.inputs["Strength"].default_value = .8
sleeve.node_tree.links.new(normal.outputs[0],sleeve.node_tree.nodes.get("Principled BSDF").inputs["Normal"])
connect_image(sleeve,normal_image,normal.inputs["Color"])

# Every editable neutral cylinder is deformed along its own original Bezier.
# A point, incoming handle, and outgoing handle are expressed in millimetres.
routes = {
 "Outer": [((162,104,3),(162,104,-10),(162,104,24)),
           ((217,58,44),(199,84,47),(240,25,41)),
           ((228,-83,23),(246,-43,30),(211,-119,17)),
           ((116,-154,-22),(156,-154,-9),(79,-154,-33)),
           ((55,-111,-39),(55,-139,-39),(55,-98,-39))],
 "Inner": [((162,46,3),(162,46,-10),(162,46,21)),
           ((201,5,35),(189,24,37),(215,-19,32)),
           ((199,-88,10),(214,-66,16),(179,-114,2)),
           ((119,-135,-27),(141,-135,-17),(95,-135,-37)),
           ((82,-111,-39),(82,-129,-39),(82,-98,-39))]
}

for label, knots in routes.items():
    curve = bpy.data.curves.new(label+" coolant route",'CURVE')
    curve.dimensions = '3D'
    curve.twist_mode = 'MINIMUM'
    curve.resolution_u = 18
    curve.use_path = True
    curve.use_deform_bounds = False
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(knots)-1)
    start = vec(knots[0][0])
    total = 0
    for q,(p,a,b) in zip(spline.bezier_points,knots):
        q.co = vec(p)-start
        q.handle_left_type = q.handle_right_type = 'FREE'
        q.handle_left = vec(a)-start
        q.handle_right = vec(b)-start
        q.radius = 1
    for a,b in zip(list(spline.bezier_points)[:-1],list(spline.bezier_points)[1:]):
        samples = interpolate_bezier(a.co,a.handle_right,b.handle_left,b.co,65)
        total += sum((a-b).length for a,b in zip(samples,samples[1:]))
    guide = design_object(label+" • editable hose route",curve,TUBE)
    guide.location += start
    guide.hide_render = True
    guide.hide_set(True)
    n, sides = math.ceil(total/3.2),28
    # Construct directly in Blender's local +X axis for the Curve modifier.
    pts = [(x*total/n,5.25*math.cos(i*TAU/sides),5.25*math.sin(i*TAU/sides))
           for x in range(n+1) for i in range(sides)]
    faces = [(j*sides+i,j*sides+(i+1)%sides,(j+1)*sides+(i+1)%sides,(j+1)*sides+i)
             for j in range(n) for i in range(sides)]
    mesh = bpy.data.meshes.new(label+" • sleeve")
    mesh.from_pydata(pts,[],faces)
    mesh.materials.append(sleeve)
    uv = mesh.uv_layers.new(name="Bias weave in millimetres")
    for f in mesh.polygons:
        j,i = divmod(f.index,sides)
        f.use_smooth = True
        for idx,(uu,vv) in zip(f.loop_indices,((i,j),(i+1,j),(i+1,j+1),(i,j+1))):
            uv.data[idx].uv = (uu*3/sides,vv*total/n/10.99)
    tube = design_object(label+" • woven pressure line",mesh,TUBE)
    tube.location += start
    bend = tube.modifiers.new("Deform along editable coolant path",'CURVE')
    bend.object = guide
    bend.deform_axis = 'POS_X'

    for end,(origin, axis) in enumerate(((knots[0][0],(0,0,1)),(knots[-1][0],(0,-1,0)))):
        tag = label+(" • radiator union" if end == 0 else " • pump union")
        lathe(tag,origin,axis,
              [(-3,6.4,0),(-.7,8.15,0),(.4,8.5,1),(2.8,8.5,1),(3.1,7.25,0),
               (4.1,7.25,0),(4.6,8.15,0),(7.8,8.15,0),(8.4,6.7,1),
               (12.1,6.7,1),(13,6.25,1),(13.25,5.6,1)], [gun,rubber],TUBE)
        for k in (5.0,6.25,7.5):
            lathe(tag+" • turned groove",origin,axis,[(k-.19,8.13,0),(k,8.26,0),(k+.19,8.13,0)],
                  [metal],TUBE,40)

# Folded header at each end: body seams and channel caps break up the edge-on
# radiator silhouette without changing the original louvre pitch or 394 mm length.
for x, direction in ((-219,1),(169,-1)):
    for y in (17.4,128.6):
        bar("End tank • rolled seam",(x,y,-20.3),(x+direction*15,y,-20.3),2.1,2.1,gun,RAD,.55)
for x in (-214.7,162):
    for y in (22.0,124.0):
        lathe("Header • rear rivet",(x,y,-24.1),(0,0,-1),
              [(0,1.8,0),(.4,2.1,0),(.9,1.6,0)],[gun],RAD,24)

# The three rotors turn inside independent, stationary bellmouths with rubber
# seats at the mounts. Keep these arcs off the animated node hierarchy.
for i, x in enumerate((-145, -25, 95)):
    origin = (x, 73, 27.0)
    lathe(
        "Fan %d • bevelled intake rim" % (i + 1),
        origin,
        (0, 0, 1),
        [
            (0, 56.05, 0),
            (0.50, 55.95, 0),
            (0.92, 56.55, 1),
            (1.10, 57.08, 1),
            (1.02, 57.35, 0),
            (0.2, 57.65, 0),
        ],
        [nylon, aqua_dark],
        RAD,
        96,
        hollow=True,
    )
    for s in (-1, 1):
        for t in (-1, 1):
            px, py = x + s * 52.5, 73 + t * 52.5
            lathe(
                "Fan • captive washer",
                (px, py, 27.77),
                (0, 0, 1),
                [
                    (0, 3.93, 0),
                    (0.29, 3.93, 0),
                    (0.47, 3.61, 1),
                    (0.47, 2.82, 1),
                    (0.29, 2.67, 0),
                ],
                [rubber, gun],
                RAD,
                32,
                hollow=True,
            )
for x in (-85, 35):
    for y in (13.8, 132.2):
        bar(
            "Daisy-chain • bus coupling",
            (x - 4.8, y, -14),
            (x + 4.8, y, -14),
            8,
            2.2,
            nylon,
            RAD,
            0.58,
        )
        for dx in (-2.75, 0, 2.75):
            bar(
                "Daisy-chain • retention rib",
                (x + dx, y - 1.2, -17.3),
                (x + dx, y - 1.2, -10.7),
                0.85,
                2.0,
                gun,
                RAD,
                0.21,
            )
# A stepped fill plug on the narrow tank return is visible from the rear.
lathe(
    "End tank • service plug",
    (-211, 73, -23.8),
    (0, 0, -1),
    [(0, 7, 0), (0.68, 7.45, 0), (1.2, 7.45, 1), (1.5, 6, 1), (1.9, 5.5, 0)],
    [nylon, gun],
    RAD,
    48,
)
lathe(
    "End tank • plug socket",
    (-211, 73, -25.71),
    (0, 0, -1),
    [(0, 2.64, 0), (0.12, 2.42, 0)],
    [well],
    RAD,
    6,
)

# Keep the assembly approachable in a new Blender session, including its original animation.
scene.render.fps = 24
if bpy.data.actions:
    scene.frame_start = 0
    scene.frame_end = max(1,round(bpy.data.actions[0].frame_range[1]))
scene.frame_set(0)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.region_3d.view_rotation = Vector((-.30,-1,.42)).to_track_quat('Z','Y')
        space.region_3d.view_distance = .78
        space.region_3d.view_location = (.005,-.005,-.004)
        space.region_3d.view_perspective = 'ORTHO'
        space.clip_start = .0001
        space.clip_end = 100
        space.overlay.show_overlays = False
        space.shading.type = 'MATERIAL'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = None
BLEND.parent.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND),compress=True)
# Keep individual parts and editable modifiers in the saved artist file. Bake
# static geometry by assembly for the phone viewer to reduce GPU draw submissions.
def batch_for_viewer(collection, name):
    objects = [o for o in group(collection).objects if o not in original_parts
               and not o.hide_render and o.type in {"MESH","CURVE"}
               and o.data.materials and o.data.materials[0] not in {side_print,sleeve}]
    if not objects:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.convert(target='MESH')
    for part in bpy.context.selected_objects:
        for layer in list(part.data.uv_layers):
            part.data.uv_layers.remove(layer)
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = ob.data.name = name


for coll, label in ((RAD,"Radiator • stamped end caps"), (BRACKET,"Pump • flange and clamps"),
                    (PUMP,"AMOLED • frame and air passages"),(TUBE,"Tubing • compression fittings")):
    batch_for_viewer(coll,label)

bpy.ops.export_scene.gltf(filepath=str(TEMP/"blender-static.glb"),export_format='GLB',
                          export_animations=False,export_extras=True,export_apply=True,
                          use_renderable=True,export_yup=True,export_image_format='AUTO',
                          export_texcoords=True,export_normals=True,export_tangents=True)


def read_glb(path):
    raw = path.read_bytes()
    length = struct.unpack_from("<I",raw,12)[0]
    return json.loads(raw[20:20+length]), raw[28+length:]


def write_glb(path, doc, buffer):
    buf = bytes(buffer) + bytes(-len(buffer)%4)
    data = json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    data += b' '*(-len(data)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(data)+len(buf),len(data),0x4e4f534a)
                     + data + struct.pack("<II",len(buf),0x004e4942)+buf)


# Preserve exact fan phases, rotation keys and the original playback
# contract across Blender import/export. Only these original accessors are copied.
old, old_buf = read_glb(BASE)
doc, binary = read_glb(TEMP/"blender-static.glb")
buffer = bytearray(binary)
nodes = {node["name"]:i for i,node in enumerate(doc["nodes"]) if "name" in node}
keys = {}


def copy_keys(index):
    if index not in keys:
        acc = dict(old["accessors"][index])
        view = dict(old["bufferViews"][acc["bufferView"]])
        start = view.get("byteOffset",0)
        count = view["byteLength"]
        buffer.extend(bytes(-len(buffer)%4))
        view["byteOffset"] = len(buffer)
        buffer.extend(old_buf[start:start+count])
        acc["bufferView"] = len(doc["bufferViews"])
        doc["bufferViews"].append(view)
        keys[index] = len(doc["accessors"])
        doc["accessors"].append(acc)
    return keys[index]


doc["animations"] = old["animations"]
for anim in doc["animations"]:
    for channel in anim["channels"]:
        target = channel["target"]
        name = old["nodes"][target["node"]]["name"]
        target["node"] = nodes[name]
        doc["nodes"][target["node"]].pop("rotation",None)
    for sample in anim["samplers"]:
        for prop in ("input","output"):
            sample[prop] = copy_keys(sample[prop])
doc["asset"]["copyright"] = old["asset"]["copyright"]
doc["buffers"][0]["byteLength"] = len(buffer)
write_glb(OUTPUT,doc,buffer)
print("RYUO ARTWORK",BLEND,BLEND.stat().st_size,OUTPUT,OUTPUT.stat().st_size)
