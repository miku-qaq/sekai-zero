"""Build the modeled GPU. Install numpy and shapely>=2.1, then run this file with Python 3.

The dimensions and color blocking follow the ASUS ROG Astral RTX 5080 Hatsune Miku
Edition gallery and specifications. The internal components are illustrative.
"""
from pathlib import Path
import math
import sys

import numpy as np
from shapely import union_all
from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon, box as rect

from fan_geometry import axial_blades
from gltf_mesh import Model, box, chamfer_box, decal, lathe, plate, xz_top, yz_left

ROOT = Path(__file__).resolve().parents[2]
TEXTURES = Path(__file__).resolve().parent / "textures"
model = Model()
mint = model.material("Anodized Miku turquoise", "139e99", .58, .32)
pale = model.material("Bright machined teal bevel", "3ab9ad", .65, .28)
deep = model.material("Deep teal enamel", "0d6c6c", .50, .34)
ink = model.material("Graphite outer mold", "22272b", .42, .32)
matte = model.material("Recess and fastener lining", "10181a", .16, .52)
plastic = model.material("Axial fan graphite", "26292c", .10, .35)
green = model.material("Axial fan seafoam", "15b7a5", .10, .32)
blackmetal = model.material("Black nickel rings", "454b51", .75, .24)
finmetal = model.material("Blackened alloy cooling fins", "323b40", .48, .49)
aluminum = model.material("Machined aluminium", "adbabd", .82, .26)
nickel = model.material("Nickel plated heat pipes", "9a958b", .84, .23)
board = model.material("Eight-layer graphite PCB", "223433", .12, .56)
laminate = model.material("Exposed edge laminate", "8d754b", .04, .64)
gold = model.material("Hard gold edge fingers", "dbac5c", .7, .30)
pink = model.material("Magenta silk-screen", "f51c9b", .3, .32)
light = model.material("Pink light guide", "ff7bcc", .18, .22, glow=[.72,.026,.30])
silver = model.material("Silkscreen satin alloy", "8caaa9", .67, .32)

N = [-1.06, .035, 1.135]
PERIMETER = chamfer_box(-1.61,-.65,1.75,.65,.059)


def part(group, material):
    return model.groups[group][material]


def disk(x, y, r, n=24):
    return Point(x,y).buffer(r,quad_segs=n)


def path(points, width):
    return LineString(points).buffer(width/2,cap_style="flat",join_style="mitre")


def textured(name, filename, metallic=.10, rough=.37):
    location = TEXTURES / filename
    if not location.exists():
        if "--draft" in sys.argv:
            return None
        raise FileNotFoundError(location)
    return model.material(name, "ffffff", metallic, rough, location, alpha=True)


def build_shroud():
    # Profiles use positions on the full-width front elevation. Several polygon windows
    # are true openings through the metal rather than a dark painted representation.
    def front(x,y):
        return (-1.61+(x-38)*.005,.65-y*.005)

    def shape(coords):
        return Polygon([front(*p) for p in coords])

    fans = union_all([disk(x,0,.542 if i<2 else .565) for i,x in enumerate(N)])
    apertures = [shape(c) for c in [
        [(467,19),(553,19),(510,66)],
        [(631,20),(678,20),(678,76)],
        [(650,232),(677,201),(677,235),(665,242)],
        [(57,40),(61,33),(89,33),(56,70)],
    ]]
    windows = fans.union(union_all(apertures))
    body = PERIMETER.difference(windows)
    plate(part("Front cast frame",ink),body,.216,.308)
    main = shape([(38,12),(50,0),(418,0),(502,82),(552,191),
                  (665,251),(668,260),(50,260),(38,249)]).intersection(PERIMETER)
    plate(part("Front cast frame",mint),main.difference(windows),.299,.323)
    # The first inlet drops into darker cast corner pockets. A narrow ground
    # edge catches light around the rim; the blades still turn clear of it.
    for outline in [
        [(54,72),(54,42),(64,31),(112,31),(87,60),(65,87)],
        [(54,182),(72,205),(127,233),(63,233),(54,223)],
    ]:
        island=shape(outline).difference(windows)
        plate(part("Stepped intake shoulders",deep),island,.323,.329)
        lip=island.difference(island.buffer(-.007,join_style="mitre"))
        plate(part("Stepped intake shoulders",blackmetal),lip,.329,.332)
    # The front bumper rises above the main skin; three angled facets catch different
    # highlights. Keeping the rail in section also makes it visible from the I/O end.
    def outer_loop(inset):
        x0,y0,x1,y1=-1.61+inset,-.65+inset,1.75-inset,.65-inset
        c=.060-.50*inset
        return [(x0+c,y0),(x1-c,y0),(x1,y0+c),(x1,y1-c),(x1-c,y1),
                (x0+c,y1),(x0,y1-c),(x0,y0+c)]
    levels=[(0,.287),(0,.347),(.014,.368),(.023,.373),(.038,.353),(.052,.326)]
    for i,((in0,z0),(in1,z1)) in enumerate(zip(levels,levels[1:])):
        lower,upper=outer_loop(in0),outer_loop(in1)
        for j in range(8):
            k=(j+1)%8
            darktip=j in [1,2,3]
            mat=(blackmetal if i in [2,3] else ink) if darktip else (pale if i==2 else mint if i!=4 else deep)
            part("Milled perimeter chamfers",mat).quad((*lower[j],z0),(*lower[k],z0),
                                                        (*upper[k],z1),(*upper[j],z1))
    # Each shroud inlet flares out above the tip ring, narrowing into a recessed throat.
    for i,x in enumerate(N):
        radius=.543 if i<2 else .566
        lathe(part("Front bellmouths",mint),x,0,
              [(radius,.307),(radius,.326),(radius-.008,.340),(radius-.018,.345),
               (.516,.327),(.506,.296),(.504,.263)])
        lathe(part("Front bellmouths",blackmetal),x,0,[(.506,.278),(.507,.296),(.504,.303),(.500,.297)])
    lathe(part("Machined intake lines",deep),N[2],0,
          [(.533,.337),(.532,.338),(.529,.336),(.526,.335)])
    for group,mat,coords,width,z in [
        ("Upper rail",matte,[(48,71),(48,21),(55,12),(419,12)],.04,.337),
        ("Lower rail",ink,[(51,191),(51,235),(58,243),(650,243)],.047,.337),
        ("Lower rail",deep,[(57,252),(665,252)],.011,.333),
        ("Tip relief",blackmetal,[(465,40),(465,25),(475,22),(675,22),(685,32),(685,224),(678,231)],.012,.312),
    ]:
        strip=path([front(*c) for c in coords],width).difference(windows)
        plate(part(group,mat),strip,z-.005,z)
    # Three separate pink enamel inserts with scarf joints on the upper rail.
    for a,b in [(69,155),(183,296),(323,430)]:
        insert=shape([(a,12),(b-5,12),(b,18),(a+2,18)])
        plate(part("Segmented magenta upper trim",deep),insert.buffer(.004),.337,.342)
        plate(part("Segmented magenta upper trim",pink),insert,.342,.352)
        edge=shape([(a+1,12),(b-5,12),(b-4,13),(a+2,13)])
        plate(part("Segmented magenta upper trim",light),edge,.352,.353)
    for y in [44,204]:
        strip=path([front(84,y),front(433,y)],.0035).intersection(main).difference(fans)
        plate(part("Panel engraving",deep),strip,.323,.324)
    artwork=textured("Front enamel silkscreen","front-print.png",.12,.57)
    if artwork:
        face=part("Front graphics",artwork)
        def layer(shape,z):
            plate(face,shape,z,z,uv=lambda x,y:((x+1.61)/3.36,(.65-y)/1.30))
        # Separate each print island from its mechanical recess. The strip near the
        # bottom has dark enamel behind type, while the dial sits on the raised rim.
        layer(rect(-1.56,-.605,.02,-.50),.339)
        layer(rect(-.80,.34,-.20,.51),.325)
        layer(rect(.26,.495,1.68,.635).difference(disk(N[2],0,.576)),.326)
        layer(rect(.38,-.613,1.725,.59).difference(disk(N[2],0,.576))
              .intersection(PERIMETER.buffer(-.030)).difference(windows),.325)
        # Clip to the sloped rim and follow its height, so printed graduations hug
        # the surface even under an edge-on camera instead of hovering over the air.
        dial=disk(N[2],0,.570).difference(disk(N[2],0,.525))
        def dial_surface(x,y,z):
            r=math.hypot(x-N[2],y)
            return x,y,.0015+float(np.interp(r,[.525,.548,.558,.566,.570],[.332,.345,.340,.326,.324]))
        for r0,r1 in [(.525,.536),(.536,.548),(.548,.558),(.558,.566),(.566,.570)]:
            band=dial.intersection(disk(N[2],0,r1).difference(disk(N[2],0,r0)))
            plate(face,band,0,0,axes=dial_surface,uv=lambda x,y:((x+1.61)/3.36,(.65-y)/1.30))



def fan(name, label, cx, material, handedness, rear=False):
    # A curved blade changes pitch as well as sweep from root to tip. Normals are
    # calculated on the sampled curved surface so studio lights travel along each blade.
    z = -.263 if rear else .215
    model.transforms[name] = {"translation":[cx,0,z]}
    if rear:
        model.transforms[name]["rotation"]=[1,0,0,0]
    # The front centre is reverse-handed. The pull-through rotor's blades also
    # sweep the other way when seen from the rear elevation of the real card.
    model.fan_rotor(name, axis="z", direction=handedness if rear else -handedness,
                    label=label, view=(math.pi, 0, 0) if rear else None)
    def section(span, chord):
        radius = .133 + .359 * span
        blade_width = (.71 - .055 * span + .025 * math.sin(math.pi * span)) * math.tau / 7
        sweep = .11 + .67 * span**1.35 + (chord - .5) * blade_width
        # Most of the crown sits just behind the rolled leading edge. Its highlight
        # curls out into the smaller, flatter airfoil at the retaining ring.
        crown = (.035 - .010 * span) * math.sin(math.pi * chord**.72)
        height = .048 + .014 * math.sin(math.pi * span) + (.079 - .034 * span) * (.48 - chord) + crown
        half_thickness = (.010 - .003 * span) * (1 - .68 * chord)
        return radius, sweep, height, half_thickness

    mesh = part(name, material)
    axial_blades(mesh, 7, handedness, section, radial_steps=13, chord_steps=10)
    # The blade tips meet an axial retaining ring. A stepped hub put the printed
    # enamel disc slightly above the rotor instead of baking it into the blades.
    lathe(mesh,0,0,[(.486,.015),(.493,.017),(.496,.033),(.495,.087),(.49,.091),(.487,.088),(.486,.015)])
    lathe(part(name,ink),0,0,[(0,.014),(.134,.014),(.162,.061),(.161,.09),(.15,.107),(0,.107)])
    lathe(part(name,pink if material==green else pale),0,0,[(.159,.088),(.163,.096),(.158,.106),(.143,.112),(.14,.108)])
    decalmat = textured(f"Rotor medallion {name}", "hub-01.png" if material==green else "hub-rog.png", .35,.29)
    if decalmat:
        r=.15
        decal(part(name,decalmat),[(-r,r,.113),(-r,-r,.113),(r,-r,.113),(r,r,.113)])

    # The cage and motor leads are bolted to the shroud. They stay in place
    # behind the rotating medallion, swept blades and tip ring.
    def mount(x, y, h):
        return cx + x, -y if rear else y, z - h if rear else z + h

    stator = part("Stationary axial motor brackets", ink)
    plate(stator, disk(0, 0, .138, 18), -.037, -.005, mount)
    for i in range(4):
        angle = i * math.tau / 4 + .42
        def arm(radius, tangent):
            return (radius * math.cos(angle) - tangent * math.sin(angle),
                    radius * math.sin(angle) + tangent * math.cos(angle))
        shape = Polygon([arm(.103,-.032), arm(.205,-.029), arm(.508,.025),
                         arm(.510,.058), arm(.19,.008), arm(.107,.020)])
        plate(stator, shape, -.034, -.010, mount)
        anchor = arm(.267, .003)
        plate(part("Motor bracket fasteners", blackmetal), disk(*anchor, .021, 8),
              -.011, -.006, mount)
        screw(*anchor, -.005, .015, mount)
        if i == 2:
            for offset in (-.005, .006):
                wire = LineString([arm(.135,offset), arm(.213,offset-.004),
                                   arm(.455,offset+.029), arm(.501,offset+.034)])
                plate(part("Bound motor leads", matte), wire.buffer(.004, quad_segs=3),
                      -.009, -.003, mount)


def build_cooler():
    # A saw-slit fin bank remains visible edge-on through both the rotors and side opening.
    def yz(y,z,x):
        return (x,y,z)

    # Folded lips turn back towards the aluminium fin stack. Each bank stops
    # at its compression gap rather than passing through the end of the frame.
    profile = Polygon(
        [
            (-0.56, -0.127),
            (-0.518, -0.176),
            (-0.27, -0.176),
            (-0.248, -0.154),
            (0.244, -0.154),
            (0.271, -0.176),
            (0.518, -0.176),
            (0.56, -0.127),
            (0.56, 0.125),
            (0.512, 0.176),
            (0.38, 0.176),
            (0.36, 0.158),
            (-0.36, 0.158),
            (-0.38, 0.176),
            (-0.513, 0.176),
            (-0.56, 0.125),
        ]
    )
    for x0,x1,steps in [(-1.51,-.73,31),(-.692,.13,32),(.175,.71,21),(.747,1.638,35)]:
        for x in np.linspace(x0,x1,steps):
            plate(part("119 individual cooling fins",finmetal),profile,x-.0045,x+.0045,yz)
            for y in (-0.56, 0.56):
                # Real inclined folds remain visible through the rotating fans.
                lead = 0.017 if x < x1 - 0.02 else -0.017
                part("Pressed cooling-fin hems", blackmetal).quad(
                    (x, y, -0.119),
                    (x, y, 0.115),
                    (x + lead, y * 0.989, 0.115),
                    (x + lead, y * 0.989, -0.119),
                )
        for y in [-.33,-.07,.18,.35]:
            # Heat pipes penetrate each fin bank along its length.
            tube(part("Nickel heat pipes",nickel),(x0-.027,y,-.074),(x1+.027,y,-.074),.032,14)
    # Folded nickel returns join neighbouring heatpipe runs. Each centreline
    # segment is tangent to the next, joined by shared radial cross-sections.
    for y, radius in ((-0.20, 0.13), (0.265, 0.085)):
        last = None
        for angle in np.linspace(-math.pi * 0.5, math.pi * 0.5, 17):
            mid = np.array(
                [-1.479 - 0.093 * math.cos(angle), y + radius * math.sin(angle), -0.073]
            )
            normal = np.array([-radius * math.cos(angle), 0.093 * math.sin(angle), 0.0])
            normal /= np.linalg.norm(normal)
            ring = [
                mid + 0.026 * (math.cos(t) * normal + math.sin(t) * np.array([0, 0, 1]))
                for t in np.linspace(0, 2 * math.pi, 15)
            ]
            if last:
                for k in range(len(ring) - 1):
                    part("Heat pipe return bends", nickel).quad(
                        last[k], last[k + 1], ring[k + 1], ring[k]
                    )
            last = ring
    for i,y in enumerate([-.43,-.30,-.17,-.04,.09,.22,.35,.46]):
        z=-.093 if i%2 else -.005
        tube(part("Heat pipe terminal caps",nickel),(1.58,y,z),(1.683,y,z),.026,16)
        tube(part("Heat pipe terminal caps",aluminum),(1.681,y,z),(1.69,y,z),.019,12)
    pcb=Polygon([(-1.59,-.62),(.50,-.62),(.58,-.55),(.58,.48),(.48,.59),(-1.59,.59)])
    plate(part("PCB and edge connector",board),pcb,-.264,-.225)
    # The FR-4 tongue has an open key slot, bevelled insertion edge and a
    # projecting retention hook, all visible in silhouette on both elevations.
    tongue=Polygon([(-1.208,-.608),(-1.208,-.686),(-1.191,-.686),(-1.191,-.736),
                    (-1.181,-.754),(-1.077,-.754),(-1.077,-.697),(-1.057,-.697),
                    (-1.057,-.754),(-.367,-.754),(-.356,-.742),(-.356,-.690),
                    (-.335,-.690),(-.331,-.724),(-.293,-.724),(-.273,-.714),
                    (-.257,-.680),(-.303,-.680),(-.303,-.609)])
    plate(part("Keyed PCIe tongue and latch hook",board),tongue,-.255,-.229)
    for x0,x1 in [(-1.179,-1.081),(-1.053,-.373)]:
        box(part("Exposed laminate edge",laminate),x0,-.7541,-.250,x1,-.751,-.234)
    for x0,x1,count in [(-1.180,-1.078,11),(-1.054,-.371,71)]:
        for x in np.linspace(x0,x1,count,endpoint=False):
            width=(x1-x0)/count*.80
            for back_face in (False, True):
                bottom=-.733 if abs(x-(x1-(x1-x0)/count))<.001 and back_face else -.747
                pad=chamfer_box(x,bottom,x+width,-.688,.0015)
                depth=(-.256,-.255) if back_face else (-.229,-.228)
                plate(part("Gold PCIe 5.0 pads",gold),pad,*depth)
    for x0,x1,y0,y1 in [(-1.52,.45,-.52,-.48),(-1.52,.45,.47,.51)]:
        box(part("PCB shoulder",matte),x0,y0,-.255,x1,y1,-.19)


def tube(mesh,a,b,r,n=16):
    a,b=np.array(a),np.array(b)
    axis=b-a; axis=axis/np.linalg.norm(axis)
    helper=np.eye(3)[np.argmin(np.abs(axis))]
    u=np.cross(axis,helper);u=u/np.linalg.norm(u)
    v=np.cross(axis,u)
    for i in range(n):
        t0,t1=2*math.pi*i/n,2*math.pi*(i+1)/n
        d0=u*math.cos(t0)+v*math.sin(t0)
        d1=u*math.cos(t1)+v*math.sin(t1)
        pts=[a+d0*r,a+d1*r,b+d1*r,b+d0*r]
        norms=[d0,d1,d1,d0]
        for ids in [(0,1,2),(0,2,3)]:
            mesh.triangle([pts[k] for k in ids],[norms[k] for k in ids])
        mesh.triangle([a,a+d1*r,a+d0*r])
        mesh.triangle([b,b+d0*r,b+d1*r])


def build_frame():
    shell="Open structural rails"
    for y in [-.65,.605]:
        box(part(shell,mint),-1.59,y,.257,1.71,y+.045,.323)
        # Rear rim has a real opening for the 16-pin socket.
        segments=[(-1.59,.388),(.663,1.71)] if y>0 else [(-1.59,1.71)]
        for a,b in segments:
            box(part(shell,mint),a,y,-.387,b,y+.045,-.315)
        for x in [-1.585,1.672]:
            box(part(shell,mint),x,y,-.376,x+.045,y+.045,.322)
        box(part("Anodized side highlight",pale),-1.52,y+.042,.306,1.655,y+.045,.314)
    # Right end is an open squared arch; pipe ends and the fin bank are visible through it.
    def yz(y,z,x):
        return x,y,z
    endprofile=chamfer_box(-.625,-.376,.625,.363,.042)
    cut=chamfer_box(-.538,-.245,.538,.213,.034)
    plate(part(shell,mint),endprofile.difference(cut),1.689,1.741,yz)
    plate(part("Tip inner bevel",deep),endprofile.buffer(-.015).difference(cut.buffer(.016)),
          1.741,1.743,yz)
    for y in [-.432,0,.432]:
        tube(part("Tip threaded inserts",blackmetal),(1.744,y,-.312),(1.746,y,-.312),.016,14)
        tube(part("Tip threaded inserts",matte),(1.746,y,-.312),(1.748,y,-.312),.008,10)
    for y0,y1 in [(.601,.646),(-.642,-.604)]:
        for x in [-1.56,-.62,.42,1.64]:
            box(part("Rail pillars",ink),x,y0,-.31,x+.027,y1,.265)
    box(part("Display edge molding",ink),-1.56,.604,.132,1.658,.6508,.338)
    box(part("Light channel",blackmetal),-1.55,.589,.059,1.642,.636,.115)
    box(part("Addressable side diffuser",light),-1.53,.635,.071,1.622,.646,.103)
    for z in [.064,.11]:
        box(part("Light channel",pink),-1.534,.636,z,1.628,.644,z+.006)
    rail=textured("Side model signature","side-rail.png",.25)
    if rail:
        decal(part("Side model signature",rail),
              [(-1.55,.6516,.137),(-1.55,.6516,.334),(1.63,.6516,.334),(1.63,.6516,.137)])
    # The auxiliary-power shell, twelve load contacts and four narrow sense contacts.
    px,py,pz=.519,.638,-.270
    body=chamfer_box(px-.124,-pz-.060,px+.124,-pz+.061,.009)
    holes=[chamfer_box(px-.105+c*.036,-pz-.036+r*.042,px-.079+c*.036,-pz-.007+r*.042,.004)
           for r in range(2) for c in range(6)]
    holes += [rect(px-.051+i*.032,-pz+.036,px-.033+i*.032,-pz+.047) for i in range(4)]
    plate(part("16-pin auxiliary power socket",ink),body.difference(union_all(holes)),.522,py,xz_top)
    plate(part("16-pin auxiliary power socket",matte),body,.520,.525,xz_top)
    for hole in holes:
        center=hole.centroid
        plate(part("16-pin auxiliary power contacts",silver),disk(center.x,center.y,.0036,3),
              .526,.574,xz_top)


def build_back():
    rear="Flow-through backplate"
    hole=disk(N[2],0,.51)
    cx=-.575
    opening=chamfer_box(cx-.125,-.178,cx+.125,.178,.027)
    panel=PERIMETER.difference(hole.union(opening))
    # A notch rising from the upper long edge gives access to the cable latch.
    notch=chamfer_box(.393,.55,.645,.72,.018)
    panel=panel.difference(notch)
    plate(part(rear,mint),panel,-.348,-.296)
    # Anodized plate supports an independent illustrated layer, with the rear fan open.
    def back(x,y,z):
        return x,-y,-z
    artwork=textured("RO Ji and Hatsune Miku printed backplate","backplate-cn.png",.02,.78)
    if artwork:
        plate(part("Backplate character and model marks",artwork),
              scale(panel,xfact=1,yfact=-1,origin=(0,0)),.352,.352,back,
              uv=lambda x,y:((x+1.61)/3.36,(.65-y)/1.30))
    # In the rear elevation the PCIe fingers point up; the card is flipped around X.
    blacktip=Polygon([(.45,-.65),(1.69,-.65),(1.75,-.59),(1.75,.59),
                      (1.68,.65),(1.49,.65),(.98,.14)])
    plate(part(rear,ink),blacktip.intersection(panel).difference(disk(N[2],0,.55)),-.351,-.348)
    # The retention spring surrounds a true service window with visible board
    # underneath. Its enamelled centre sits below the four raised screw bosses.
    star=[(-.28,-.337),(-.176,-.337),(-.119,-.223),(.112,-.223),(.168,-.337),(.281,-.337),
          (.221,-.158),(.221,.16),(.281,.34),(.174,.34),(.114,.222),(-.119,.222),
          (-.176,.34),(-.281,.34),(-.223,.155),(-.223,-.155)]
    bracket=Polygon([(cx+x,y) for x,y in star])
    # Stamp the retaining spring in section: a turned rim around the central
    # window and a raised stiffening rib following each of its four arms.
    rim = opening.buffer(0.023).difference(opening.buffer(0.004))
    plate(part("Package inspection rim", blackmetal), rim, 0.357, 0.374, back)
    for side in (-1, 1):
        for end in (-1, 1):
            rib = path(
                [
                    (cx + side * 0.167, end * 0.175),
                    (cx + side * 0.188, end * 0.237),
                    (cx + side * 0.226, end * 0.294),
                ],
                0.012,
            )
            plate(part("Retention spring pressings", deep), rib, 0.368, 0.379, back)
    plate(part("Rear GPU retention assembly",ink),bracket.difference(opening),.355,.366,back)
    plate(part("Rear GPU retention assembly",mint),bracket.buffer(-.016).difference(opening.buffer(.012)),
          .366,.370,back)
    plate(part("Recessed package substrate",matte),opening.buffer(.004),.304,.311,back)
    for x,y,w,h in [(-.050,.056,.070,.096),(.044,.088,.080,.052),
                    (.044,.016,.080,.070),(-.050,-.057,.065,.096),(.044,-.077,.080,.076)]:
        chip=chamfer_box(cx+x-w/2,y-h/2,cx+x+w/2,y+h/2,.004)
        plate(part("Rear regulator packages",blackmetal),chip,.312,.327,back)
        for side in [-1,1]:
            for s in np.linspace(-.34,.34,4):
                pin=rect(cx+x+s*w-.0024,y+side*h/2-.003,cx+x+s*w+.0024,y+side*h/2+.003)
                plate(part("Package solder joints",silver),pin,.311,.315,back)
    for x in [cx-.107,cx+.106]:
        for y in np.linspace(-.140,.142,10):
            cap=rect(x-.005,y-.008,x+.005,y+.008)
            plate(part("Package decoupling banks",nickel),cap,.311,.316,back)
            plate(part("Package decoupling banks",ink),cap.buffer(-.002),.316,.318,back)
    for x in [-.224,.224]:
        for y in [-.288,.288]:
            screw(cx+x,y,.37,.028,back)
    for x,y in [(-1.55,-.566),(-1.55,.564),(-1.29,-.60),(-.13,-.60),(.53,-.60),
                (1.657,.565),(1.657,-.565),(-.88,.586),(-.12,.587),(.53,.311),(.53,-.237)]:
        screw(x,y,.356,.014 if -.1<y<.1 else .018,back)
    # The exposed outer arc of the fourth fan carries the pink graduation marks.
    ring=disk(N[2],0,.535).difference(disk(N[2],0,.510))
    plate(part("Rear fan surround",deep),ring,.343,.349,back)



def screw(x,y,z,r,axes):
    plate(part("Countersunk fasteners",blackmetal),disk(x,y,r,5),z-.003,z,axes)
    # Hex drive recessed below its chamfered rim.
    head=disk(x,y,r*.72,4)
    hole=disk(x,y,r*.35,2)
    plate(part("Countersunk fasteners",ink),head.difference(hole),z,z+.003,axes)
    plate(part("Countersunk fasteners",matte),hole,z,z+.0004,axes)


def build_io():
    # Bracket plane local axes run along Y and -Z. Five shaped apertures and the vent
    # pattern are cut through this sheet; separate cages and contact strips sit inside.
    group="Display I-O steel bracket"
    footprint=chamfer_box(-.68,-.32,.59,.315,.028)
    ports=[]
    for idx,(u,v) in enumerate([(-.47,.195),(-.206,.195),(.058,.195),(.322,.195),(-.47,-.049)]):
        length=.177; h=.072
        if idx in (0,4):
            outline=[(-length/2+.017,-h/2),(length/2-.017,-h/2),(length/2,-.001),
                     (length/2,h/2),(-length/2,h/2),(-length/2,-.001)]
        else:
            outline=[(-length/2,-h/2+.016),(-length/2+.022,-h/2),
                     (length/2,-h/2),(length/2,h/2),(-length/2,h/2)]
        ports.append(Polygon([(u+x,v+y) for x,y in outline]))
    slots=[]
    for row in range(5):
        v=-.281+row*.078
        for col in range(13):
            u=-.604+col*.088+(.02 if row%2 else 0)
            if v>-.112 and u<-.30:
                continue
            # Lightly slanted, stamped lozenges relieve the unused expansion slots.
            slots.append(Polygon([(u,v),(u+.028,v),(u+.066,v+.048),(u+.038,v+.048)]))
    shell=footprint.difference(union_all([*ports,*slots]))
    plate(part(group,aluminum),shell,1.62,1.632,yz_left)
    for p in ports:
        plate(part("Video connector cages",blackmetal),p.buffer(.014,join_style="mitre").difference(
              p.buffer(-.008,join_style="mitre")),1.594,1.636,yz_left)
        plate(part("Video connector cavities",matte),p,1.581,1.589,yz_left)
        center=p.centroid
        plate(part("Video connector tongues",ink),rect(center.x-.067,center.y-.010,
              center.x+.067,center.y+.005),1.589,1.617,yz_left)
        for i in range(12):
            u=center.x-.061+i*.0105
            plate(part("Video connector contact pins",gold),rect(u,center.y-.006,u+.005,center.y-.002),
                  1.618,1.619,yz_left)
    # Folded PCI bracket flange including two fixing slots and keyed lower tangs.
    flange=chamfer_box(-1.826,-.316,-1.619,.32,.022)
    slots=[rect(-1.827,k-.019,-1.748,k+.019).union(disk(-1.748,k,.019,6)) for k in [-.19,.20]]
    plate(part(group,aluminum),flange.difference(union_all(slots)),.577,.591,xz_top)
    for v in [-.168,.215]:
        tab=Polygon([(-.682,v-.043),(-.787,v-.03),(-.8414,v-.012),(-.8414,v+.012),
                     (-.788,v+.02),(-.682,v+.039)])
        plate(part(group,blackmetal),tab,1.619,1.632,yz_left)


def main():
    build_shroud()
    for pos, name, label, material, hand in zip(N,["rotor-front-left","rotor-front-center","rotor-front-right"],
                                                ["左扇","中扇","右扇"],[plastic,plastic,green],[1,-1,1]):
        fan(name,label,pos,material,hand)
    fan("rotor-rear","背扇",N[2],green,-1,rear=True)
    model.fan_view((.08,-.12,0), ["rotor-front-left","rotor-front-center","rotor-front-right"])
    build_cooler()
    build_frame()
    build_back()
    build_io()
    dest=ROOT / ("work/astral-model/draft.glb" if "--draft" in sys.argv else "public/models/astral-miku.glb")
    model.write(dest, title="ROG Astral RTX 5080 · RO姬 × 初音未来",
                credit="Geometry: SEKAI ZERO. Mainland print references: ASUS ROG China. ROG and RO Ji: ASUS. Hatsune Miku: Crypton Future Media.")
    print(f"{dest.name}: {dest.stat().st_size:,} bytes; "
          f"{sum(len(p.indices)//3 for g in model.groups.values() for p in g.values()):,} triangles")


if __name__=="__main__":
    main()
