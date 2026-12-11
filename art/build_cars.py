"""Rebuild the three glTF race bodies and the editable Blender library in background mode."""
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "cars"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {
    "TeamPaint": (.94, .12, .022), "Accent": (.98, .84, .49),
    "Carbon": (.022, .028, .034), "Rubber": (.035, .042, .046),
    "Glass": (.043, .10, .125), "Steel": (.23, .27, .28),
    "Bright": (.85, .88, .78), "Brake": (.65, .016, .008),
    "Rim": (.055, .066, .072), "Amber": (1, .34, .018)
}
materials = {}
for name, rgb in palette.items():
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    materials[name] = material

def xyz(x, h, z):
    return (x, -z, h)

def part(name, vertices, faces, finish):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([xyz(*p) for p in vertices], [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.data.materials.append(materials[finish])
    return obj

def box(name, x, h, z, w, height, length, finish):
    vs = [(x+i*w/2,h+j*height/2,z+k*length/2)
          for k in (-1,1) for j in (-1,1) for i in (-1,1)]
    return part(name,vs,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],finish)

def rings(name, sections, finish):
    n = len(sections[0])
    faces = [tuple(range(n)), tuple(range((len(sections)-1)*n,len(sections)*n))]
    for j in range(len(sections)-1):
        for i in range(n):
            a,b = j*n+i,j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    return part(name,[v for ring in sections for v in ring],faces,finish)

def axle(name, x,h,z, layers, finish, sides=24):
    return rings(name,[[(x+offset,h+radius*math.sin(i*math.tau/sides),
                         z+radius*math.cos(i*math.tau/sides)) for i in range(sides)]
                       for offset,radius in layers],finish)

def annulus(name, x, h, z, layers, finish, sides=32):
    verts=[(x+d,h+r*math.sin(i*math.tau/sides),z+r*math.cos(i*math.tau/sides))
           for d,r in layers for i in range(sides)]
    faces=[(j*sides+i,j*sides+(i+1)%sides,(j+1)*sides+(i+1)%sides,(j+1)*sides+i)
           for j in range(len(layers)-1) for i in range(sides)]
    return part(name,verts,faces,finish)

def bar(name,a,b,r,finish):
    start,end = Vector(a),Vector(b)
    axis = (end-start).normalized()
    ref = Vector((1,0,0)) if abs(axis.x)<.8 else Vector((0,1,0))
    u = axis.cross(ref).normalized()*r
    v = axis.cross(u)
    return rings(name, [[tuple(p+u*math.cos(i*math.tau/4)+v*math.sin(i*math.tau/4))
                         for i in range(4)] for p in (start,end)],finish)

def profile(z, keys):
    for (a,x),(b,y) in zip(keys,keys[1:]):
        if z <= b:
            return x+(y-x)*(z-a)/(b-a)
    return keys[-1][1]

def running_gear(wheel_z):
    rear, front = wheel_z
    first = set(collection.objects)
    for side in (-1, 1):
        x = side*.48
        box("Box section frame rail",x,.27,.12,.14,.17,3.58,"Steel")
        bar("Rear frame kickup",(x,.27,-1.02),(x,.53,-1.53),.081,"Steel")
        box("Rear frame extension",x,.53,-1.79,.14,.14,.56,"Steel")
        bar("Rear trailing arm",(x,.31,-.71),(side*.73,.35,rear),.049,"Rim")
        for z in wheel_z:
            # The hub overlaps the inner barrel at the wheel's steering and spin pivot.
            axle("Hub carrier",side*.94,.36,z,
                 [(side*d,r) for d,r in [(-.17,.074),(-.095,.104),(0,.103)]],"Steel",12)["damageRole"]="mechanical"
            axle("Brake rotor",side*.94,.36,z,[(-side*.105,.205),(-side*.08,.205)],"Steel")
            bar("Damper",(side*.81,.36,z),(x,.63,z-.09),.042,"Amber")
        for dz in (-.26,.26):
            for h in (.29,.48):
                bar("Front control arm",(x,h,front+dz),(side*.855,h,front),.034,"Steel")
        box("Front upright",side*.855,.38,front,.09,.27,.10,"Rim")
    for z in (-2.03,.05,front):
        box("Chassis crossmember",0,.53 if z < -2 else .29,z,1.08,.12,.13,"Steel")
    axle("Live rear axle",0,.36,rear,[(-.89,.075),(.89,.075)],"Steel",12)
    axle("Differential housing",0,.36,rear,
         [(-.24,.08),(-.15,.156),(-.075,.178),(.10,.178),(.21,.086)],"Rim",12)["damageRole"]="mechanical"
    bar("Differential input shaft",(0,.36,rear+.09),(0,.34,.50),.049,"Steel")
    bar("Rear lateral link",(-.60,.48,rear-.15),(.74,.35,rear-.08),.028,"Steel")
    for obj in set(collection.objects)-first:
        obj["chassis"] = True

def make_car(kind):
    truck = kind == "hauler"
    sedan = kind == "vector"
    nose = 2.43 if truck else 2.38
    height = .99 if truck else (.90 if sedan else .84)
    tail = -2.45 if truck else -2.33
    wheel_z = [-1.48,1.43]
    running_gear(wheel_z)
    keys = [(tail,.85),(tail+.17,1.01),(-1.55,1.06),(-.78,1.015),(.74,1.014),
            (1.43,1.07),(1.98,1.00),(nose,.84 if truck else .82)]
    deck = [(tail,height-.08),(-1.75,height+.015),(-.8,height+.02),(.7,height+.06),
            (1.48,height+.02),(2.02,height-.015),(nose,height-(.04 if truck else .16))]
    cut_front, cut_rear = 1.91, -1.96
    door_rear, door_front = -.91, .90
    zs = set(z for z,_ in keys+deck) | {cut_front,cut_rear,door_rear,door_front,.94}
    # Wheel arches already contribute dense longitudinal samples.
    zs.update(z for i in range(13) for z in [tail+(nose-tail)*i/12]
              if all(abs(z-wz)>.426 for wz in wheel_z))
    for wz in wheel_z:
        zs.update(wz+.425*math.cos(i*math.pi/14) for i in range(15))
    sections = []
    for z in sorted(zs):
        w,top = profile(z,keys),profile(z,deck)
        arch = max([.12]+[.355+math.sqrt(max(0,.425**2-(z-wz)**2)) for wz in wheel_z if abs(z-wz)<=.426])
        shoulder = max(arch+.019,top-.085)
        # Crown the hood and roll the shoulder into the sides with a few broad facets.
        sections.append([(x,h,z) for x,h in [(-.54,arch),(-w+.035,arch),(-w,shoulder),
                           (-w+.025,top-.035),(-w+.065,top),(-w*.69,top+.032),
                           (0,top+.05),(w*.69,top+.032),(w-.065,top),(w-.025,top-.035),
                           (w,shoulder),(w-.035,arch),(.54,arch)]])
    core=[r for r in sections if cut_rear<=r[0][2]<=cut_front]
    door_rings=[r for r in core if door_rear<=r[0][2]<=door_front]
    def side_row(ring,side):
        bottom,shoulder=(11,10) if side>0 else (1,2)
        x0,y0,z=ring[bottom]
        x1,y1,_=ring[shoulder]
        return [(x0+(x1-x0)*(h-y0)/(y1-y0),h,z)
                for h in (y0,.195,.265,(.265+y1)/2,y1)]

    shell_verts=[v for r in core for v in r]
    # Run the inner returns across the arch instead of through the tire.
    # The flat floor stays inboard with vertical walls up to the returns.
    floor=len(shell_verts)
    shell_verts.extend((x,.12,r[0][2]) for r in (core[0],core[-1]) for x in (-.54,.54))
    shell_faces=[(floor,floor+1,floor+3,floor+2)]
    for wz in wheel_z:
        well=[j for j,r in enumerate(core) if abs(r[0][2]-wz)<=.426]
        for edge in (0,12):
            wall=[13*j+edge for j in range(well[0]-1,well[-1]+2)]
            shell_faces.append(tuple(wall))
    for j in range(len(core)-1):
        for i in range(12):
            # The removable skin owns this part of the side, right up to the shoulder.
            if i in (1,10) and door_rear<=core[j][0][2]<door_front:
                continue
            if core[j][0][2]>=.94 and 4<=i<=7:
                continue
            a,b=j*13+i,j*13+(i+1)%13
            # Match intermediate seam vertices too. A straight fender edge
            # would otherwise open a crack when the door edge bends.
            if i in (1,10) and (core[j+1][0][2]==door_rear or core[j][0][2]==door_front):
                front=core[j][0][2]==door_front
                row=side_row(core[j if front else j+1],1 if i==10 else -1)
                start=len(shell_verts)
                shell_verts.extend(row[1:-1])
                edge=[a,b] if front else [b+13,a+13]
                mids=list(range(start,start+3))
                if front==(i==10):
                    mids.reverse()
                chain=[edge[0],*mids,edge[1]]
                other=[b+13,a+13] if front else [a,b]
                shell_faces.extend((other[1],u,v) for u,v in zip(chain,chain[1:]))
                shell_faces.append((other[1],edge[1],other[0]))
            else:
                shell_faces.append((a,b,b+13,a+13))
    part("Stamped bodywork",shell_verts,shell_faces,"TeamPaint")
    bonnet=[r[4:9] for r in core if r[0][2]>=.94]
    hood_faces=[(j*5+i,j*5+i+1,j*5+i+6,j*5+i+5) for j in range(len(bonnet)-1) for i in range(4)]
    part("Stamped hood",[v for r in bonnet for v in r],hood_faces,"TeamPaint")["panel"]="hood"
    for xx in (-.48,.48):
        bar("Hood underside rib",(xx,profile(1.0,deck),1.0),(-xx,profile(1.85,deck),1.85),.023,"Steel")["panel"]="hood"
    box("Engine bay floor",0,.225,1.38,1.08,.07,1.37,"Carbon")
    box("V8 block",0,.46,1.34,.62,.34,.74,"Rim")["damageRole"]="mechanical"
    box("Air plenum",0,.718,1.32,.39,.14,.50,"Carbon")["damageRole"]="mechanical"
    for side in (-1,1):
        box("Valve cover",side*.31,.61,1.34,.19,.12,.68,"Steel")["damageRole"]="mechanical"
        for j in range(4):
            z=1.08+j*.16
            bar("Header primary",(side*.40,.55,z),(side*.50,.33,z-.08),.036,"Steel")
            bar("Ignition lead",(side*.24,.68,z),(side*.39,.60,z+.06),.012,"Amber")
        bar("Front frame rail",(side*.50,.25,.95),(side*.50,.37,2.20),.046,"Steel")
        bar("Tail diagonal",(side*.52,.30,-1.6),(-side*.52,.68,-2.16),.032,"Steel")
    rings("Front clip",[r for r in sections if r[0][2]>=cut_front],"TeamPaint")["panel"]="nose"
    rings("Rear clip",[r for r in sections if r[0][2]<=cut_rear],"TeamPaint")["panel"]="tail"
    for z,sign in ((cut_front,1),(cut_rear,-1)):
        box("Reinforcement beam",0,.40,z+sign*.11,1.73,.135,.20,"Steel")
        box("Inner bulkhead",0,.47,z+sign*.015,1.40,.27,.06,"Carbon")
        for xx in (-.54,.54):
            box("Frame horn",xx,.35,z+sign*.13,.16,.18,.27,"Rim")
    for j in range(6):
        box("Cooling fins",0,.49+j*.043,cut_front+.054,1.29,.017,.026,"Steel")
    # Side skirts, cut wheel openings, exposed brake discs and pressed race rims.
    for side in (-1,1):
        door="doorL" if side>0 else "doorR"
        # Carry the tub and intrusion beams on the reinforced frame. Split
        # them at the center station so they follow a bent frame rail.
        for direction in (-1,1):
            box("Inner door tub",side*.675,.50,direction*.45,.07,.55,.90,"Carbon")["damageRole"]="structure"
            for h in (.38,.64):
                bar("Side intrusion bar",(side*.745,h,0),(side*.745,h+.022*direction,.87*direction),
                    .033,"Steel")["damageRole"]="structure"
        # Interpolate the very same lower edge and shoulder as the fenders.
        # The stripe is part of the contour, so no floating plate or hidden wall.
        rows=[side_row(ring,side) for ring in door_rings]
        for name,finish,levels in [("Door race skin","TeamPaint",[2,3]),
                                   ("Sill flash","Accent",[1]),
                                   ("Composite sill","Carbon",[0])]:
            verts=[v for row in rows for v in row[min(levels):max(levels)+2]]
            n=len(levels)+1
            faces=[(a,a+n,a+n+1,a+1) for j in range(len(rows)-1)
                   for i in range(n-1) for a in [j*n+i]]
            part(name,verts,faces,finish)["panel"]=door
        for wz in wheel_z:
            # A narrow facet rolls the painted edge into the wheel opening.
            lip=[]
            for i in range(15):
                a=math.pi*i/14
                z=wz+.425*math.cos(a)
                h=.355+.425*math.sin(a)
                w=profile(z,keys)
                lip.extend([(side*(w+.003),h+.003,z),
                            (side*(w+.004),h+.025,z)])
            lip_faces=[(i*2,(i+1)*2,(i+1)*2+1,i*2+1) for i in range(14)]
            part("Fender lip",lip,lip_faces,"TeamPaint")
            first=set(collection.objects)
            beads=[(-.16,.232),(-.155,.31),(-.12,.353),(-.09,.355),
                   (.065,.355),(.105,.345),(.13,.315),(.13,.232)]
            segments=32
            verts=[(side*(.94+d),.36+r*math.sin(i*math.tau/segments),wz+r*math.cos(i*math.tau/segments))
                   for d,r in beads for i in range(segments)]
            faces=[(j*segments+i,j*segments+(i+1)%segments,k*segments+(i+1)%segments,k*segments+i)
                   for j in range(len(beads)) for k in [(j+1)%len(beads)] for i in range(segments)]
            tire=part("Racing slick",verts,faces,"Rubber")
            tire["tire"]=True
            for face in tire.data.polygons:
                face.use_smooth=True
            axle("Wheel barrel",side*.94,.36,wz,[(-side*.155,.233),(side*.10,.233)],"Rim")
            annulus("Rim flange",side*1.061,.36,wz,[(0,.239),(0,.22)],"Steel")
            axle("Rim dish",side*1.045,.36,wz,[(0,.207),(side*.008,.197)],"Rim")
            for i in range(8):
                a = i*math.tau/8
                bar("Wheel spoke",(side*1.07,.36+.07*math.sin(a+.1),wz+.07*math.cos(a+.1)),
                    (side*1.068,.36+.195*math.sin(a),wz+.195*math.cos(a)),.016,"Steel")
            axle("Center lock",side*1.075,.36,wz,[(0,.066),(side*.018,.061)],"Amber",6)
            for a in (.5, .72):
                mark=(side*1.078,.36+.284*math.sin(a),wz+.284*math.cos(a))
                end=(mark[0],.36+.284*math.sin(a+.12),wz+.284*math.cos(a+.12))
                bar("Tire paint mark",mark,end,.015,"Bright")["tire"]=True
            for obj in set(collection.objects)-first:
                obj["wheel"]=(2 if wz>0 else 0)+(1 if side>0 else 0)
    rear = -.47 if truck else (-1.45 if sedan else -1.66)
    roofback = -.43 if truck else (-.9 if sedan else -.84)
    front, rooffront = (.99,.43) if truck else (1.04,.34 if sedan else .21)
    roof = 1.70 if truck else (1.54 if sedan else 1.41)
    base = height+.025
    def cab(z,bottom,top,w):
        return [(-.94,bottom,z),(-w,top-.035,z),(-w+.08,top,z),
                (w-.08,top,z),(w,top-.035,z),(.94,bottom,z)]
    rings("Flush glazing",[cab(rear,base,base+.07,.88),cab(roofback,base,roof,.75),
          cab(rooffront,base,roof,.75),cab(front,base,base+.068,.89)],"Glass")["damageRole"]="glass"
    def roof_section(z, rise, width):
        return [(-width,roof-.01+rise,z),(-width*.7,roof+.014+rise,z),
                (0,roof+.025+rise,z),(width*.7,roof+.014+rise,z),
                (width,roof-.01+rise,z),(width,roof-.025,z),(-width,roof-.025,z)]
    rings("Painted roof",[roof_section(roofback-.01,0,.71),
         roof_section((roofback+rooffront)/2,.018,.72),
         roof_section(rooffront+.01,0,.71)],"TeamPaint")
    for side in (-1,1):
        for za,zb in [(rear,roofback),(front,rooffront)]:
            bar("Body pillar",(side*.924,base+.025,za),(side*.75,roof-.014,zb),.039,"TeamPaint")
        bar("Window rail",(side*.75,roof-.004,roofback),(side*.75,roof-.004,rooffront),.032,"TeamPaint")
        bar("Door pillar",(side*.93,base,roofback+.24),(side*.752,roof-.025,roofback+.24),.042,"Carbon")
        mirror=[(.93,.04,.06),(1.00,.06,.085),(1.10,.045,.065)]
        rings("Door mirror",[[(side*x,base+.16+h,.67+z) for h,z in
             [(-hh,-zz),(-hh,zz),(hh*.6,zz),(hh,-zz*.55)]]
             for x,hh,zz in mirror],"TeamPaint")["panel"]="doorL" if side>0 else "doorR"
        # Black woven window net, following the taper from sill to roof rail.
        for j in range(5):
            zz=roofback+.14+j*.138
            bar("Window net webbing",(side*.94,base+.07,zz),(side*.766,roof-.055,zz),.012,"Carbon")
        for t in (.25,.55,.81):
            xx=side*(.943-.187*t)
            hh=base+(roof-base)*t
            bar("Window net cross strap",(xx,hh,roofback+.10),(xx,hh,roofback+.74),.013,"Carbon")
        # Cut the diagonal livery at the door seam so it leaves with its panel.
        for j in range(3):
            z=-.85-j*.17
            stripe=[(z,.75),(z-.10,.75),(z+.09,.54),(z+.19,.54)]
            for direction in (-1,1):
                poly=[]
                for (u,h),(v,k) in zip(stripe,stripe[1:]+stripe[:1]):
                    if direction*(u-door_rear)>=0:
                        poly.append((u,h))
                    if (u-door_rear)*(v-door_rear)<0:
                        poly.append((door_rear,h+(k-h)*(door_rear-u)/(v-u)))
                if len(poly)<3:
                    continue
                def stripe_point(u,h):
                    w=profile(u,keys)
                    t=(h-.12)/(profile(u,deck)-.085-.12)
                    return (side*(w-.035*(1-t)+.004),h,u)
                mark=part("Quarter stripe",[stripe_point(u,h) for u,h in poly],
                          [tuple(range(len(poly)))],"Accent")
                if direction>0:
                    mark["panel"]="doorL" if side>0 else "doorR"
    # Front fascia with individually modelled intakes, lights, splitter and hood vents.
    # Tapered fascia and splitter follow the narrowed nose instead of extending
    # rectangular trim beyond the painted bumper.
    splitter=[(-.97,nose-.32),(.97,nose-.32),(.84,nose+.04),(-.84,nose+.04)]
    rings("Splitter",[[(x,h,z) for x,z in splitter] for h in (.095,.16)],"Carbon")
    grille=[(-.66,.31),(.66,.31),(.74,.54),(-.74,.54)]
    rings("Grille surround",[[(x,h,z) for x,h in grille] for z in (nose+.006,nose+.026)],"Carbon")
    for k in range(4):
        box("Grille slat",0,.337+k*.055,nose+.031,1.28+k*.035,.012,.014,"Steel")
    for side in (-1,1):
        lamp=[(side*.48,height-.22),(side*.78,height-.20),
              (side*.76,height-.12),(side*.50,height-.14)]
        rings("Light bezel",[[(x,h,z) for x,h in lamp] for z in (nose+.014,nose+.024)],"Carbon")
        light=[(side*.51,height-.19),(side*.75,height-.175),
               (side*.74,height-.145),(side*.52,height-.16)]
        part("Running light",[(x,h,nose+.028) for x,h in light],[(0,1,2,3)],"Bright")
        for k in range(4):
            z = 1.12+.064*k
            box("Heat extractor",side*.55,profile(z,deck)+.046,z,.24,.016,.038,"Carbon")["panel"]="hood"
        box("Tail lamp",side*.67,height-.188,tail-.012,.46,.105,.034,"Brake")
    box("Rear valance",0,.27,tail-.002,1.64,.16,.04,"Carbon")
    box("Rear fascia band",0,height-.19,tail-.013,1.77,.18,.032,"Rim")
    for side in (-1,1):
        for j in range(3):
            box("LED rear blade",side*(.80-.115*j),height-.18,tail-.038,.086,.064,.02,"Brake")
        bar("Rear glass brace",(side*.46,base+.077,rear-.009),
            (side*.46,roof+.007,roofback-.012),.015,"Steel")
        bar("Windshield retaining strip",(side*.49,base+.078,front+.008),
            (side*.49,roof+.004,rooffront+.008),.013,"Rim")
    box("Rear tow marker",-.62,.255,tail-.029,.16,.054,.035,"Amber")
    for i in range(7):
        box("Diffuser fin",(i-3)*.21,.17,tail+.08,.025,.15,.32,"Carbon")
    if truck:
        box("Tonneau cover",0,height+.057,-1.52,1.74,.03,1.68,"Carbon")
        for k in range(7):
            box("Bed rib",0,height+.077,-.86-k*.19,1.70,.014,.021,"Rim")
    for x in (-.63,.63):
        box("Spoiler bracket",x,height+.06,tail+.14,.045,.22,.08,"Carbon")
    box("Rear spoiler",0,height+.18,tail+.115,1.99,.055,.24,"Carbon")
    for side in (-1,1):
        box("Spoiler endplate",side*.97,height+.18,tail+.115,.03,.14,.26,"TeamPaint")
    for obj in collection.objects:
        if obj.name.startswith(("Painted roof","Body pillar","Window rail","Door pillar",
                                "Window net","Rear glass brace","Windshield retaining strip")):
            obj["damageRole"]="structure"
        if obj.name.startswith(("Splitter","Grille","Light bezel","Running light")):
            obj["panel"]="nose"
        elif obj.name.startswith(("Tail lamp","Rear valance","Rear fascia","LED rear","Rear tow","Diffuser","Spoiler","Rear spoiler")):
            obj["panel"]="tail"

for idx,kind in enumerate(["kestrel","vector","hauler"]):
    collection = bpy.data.collections.new(kind)
    bpy.context.scene.collection.children.link(collection)
    make_car(kind)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in collection.objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / (kind+".glb")),export_format="GLB",
                              use_selection=True, export_yup=True, export_extras=True)
    for obj in collection.objects:
        obj.location.x += idx*3.4
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art"/"field.blend"))
