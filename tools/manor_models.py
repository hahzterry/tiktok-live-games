"""Build the Midnight Manor cast in Blender and bake indexed, per-pivot meshes.
Run with Blender's bpy package or blender -b -P tools/manor_models.py.
"""
import bpy, bmesh, math, json, struct, base64, os
from mathutils import Vector, Euler
from pathlib import Path
from math import pi, sin, cos
R = Path(__file__).resolve().parents[1]
OUT = R / "games" / "046-midnight-manor"
bpy.ops.wm.read_factory_settings(use_empty=True)
mats, batches, pivots = {}, {}, {}
# Gloss amount also drives clearcoat in the WebGL material.
def material(name, hexcode, gloss=25):
    color = tuple(bytes.fromhex(hexcode))
    m = bpy.data.materials.new(name)
    m.diffuse_color = tuple((n/255)**2.2 for n in color)+(1,)
    m.metallic = min(1, gloss/220) if gloss<250 else 0
    m.roughness = .15 if gloss>145 else .38
    mats[name] = (m, color, gloss)

for m in [('snow','e4ffff'), ('edge','aff4ff'), ('midnight','180e31',82), ('iris','1d133c',94),
          ('cream','fff3cb',35), ('gold','ffb92a',215), ('light','ffe28c',184), ('bronze','a25327',150),
          ('plum','5c2692',60), ('grape','2e1558',75), ('slate','2e2044',42), ('paw','2e1b3a',34),
          ('toe','492759',34), ('pad','fb729a',30), ('pink','ff7293',28), ('cherry','be103f',98),
          ('ruby','f72350',125), ('sky','11d2fc',112), ('ink','1e2978',91), ('jade','11c98f',80),
          ('mist','97fff4',254), ('spark','fffbda',255), ('aqua','00a9c6',156), ('pine','0d696d',60),
          ('violet','7b4aff',106), ('wine','7c1442',40), ('wood','4e214c',50), ('felt','ca2848',52)]:
    material(*m)

def basis(p): return (p[0], -p[2], p[1])
def part(key, loc=(0,0,0)):
    global current
    current = key
    p=bpy.data.objects.new(key,None)
    bpy.context.scene.collection.objects.link(p)
    p.location = basis(loc);p.empty_display_size=.16
    pivots[key]=p
    batches[key]=[bytearray(),[]]

def mesh(name, verts, faces, mat, at=(0,0,0), rot=(0,0,0), bevel=0, smooth=True):
    rotation=Euler(rot).to_matrix()
    data=bpy.data.meshes.new(name)
    coords=[basis(rotation @ Vector(co)+Vector(at)) for co in verts]
    data.from_pydata(coords, [], faces)
    bm=bmesh.new();bm.from_mesh(data)
    if bevel:
        # Bevel needs a consistent winding on both faces incident to each edge.
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.normal_update()
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bevel,segments=2,affect='EDGES',profile=.5)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(data);bm.free()
    data.update()
    if smooth:
        data.polygons.foreach_set('use_smooth',[True]*len(data.polygons))
    data.materials.append(mats[mat][0])
    ob=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(ob);ob.parent=pivots[current]
    data.calc_loop_triangles()
    blob,faces=batches[current]
    mapping={}
    for tri in data.loop_triangles:
        for i in tri.vertices:
            v=data.vertices[i]
            n=v.normal if smooth else tri.normal
            xyz=tuple(round(x*5000) for x in (v.co.x,v.co.z,-v.co.y))
            normal=tuple(round(x*127) for x in (n.x,n.z,-n.y))
            sig=xyz+normal
            if sig not in mapping:
                mapping[sig]=len(blob)//13
                blob.extend(struct.pack('<hhhbbbBBBB',*sig,*mats[mat][1],mats[mat][2]))
            faces.append(mapping[sig])

def lathe(name, rings, color, at=(0,0,0), rot=(0,0,0), sides=20, smooth=True, wave=False):
    vs=[];fs=[]
    for i,(h,r,*offset) in enumerate(rings):
        for j in range(sides):
            a=j*2*pi/sides
            wob=(.11*cos(7*a)+.055*sin(3*a))*max(0,1-i/4) if wave else 0
            vs.append((r*cos(a)+(offset[0] if offset else 0),h+wob,r*sin(a)))
            if i:
                v=(i-1)*sides+j;k=(i-1)*sides+(j+1)%sides
                fs.append([v,v+sides,k+sides,k])
    fs.extend([list(range(sides)),list(range(len(vs)-sides,len(vs)))[::-1]])
    mesh(name,vs,fs,color,at,rot,smooth=smooth)
def ball(pos,scale,color,rot=(0,0,0),n=12):
    vs=[];fs=[];div=n//2
    for i in range(1,div):
        a=pi*i/div
        for j in range(n):
            t=j*2*pi/n
            vs.append((scale[0]*sin(a)*cos(t),scale[1]*cos(a),scale[2]*sin(a)*sin(t)))
            k=i*n+j;q=i*n+(j+1)%n
            if i>1:fs.append([k-2*n,q-2*n,q-n,k-n])
    vs.extend([(0,scale[1],0),(0,-scale[1],0)])
    for j in range(n):
        k=(j+1)%n;b=(div-2)*n
        fs.extend([[len(vs)-2,j,k],[len(vs)-1,b+k,b+j]])
    mesh('Orb',vs,fs,color,pos,rot)
def ring(pos,r,t,color,rot=(0,0,0),n=24):
    # Torus lies in the XY plane.
    vs=[];fs=[]
    for i in range(n):
        a=i*2*pi/n
        for j in range(6):
            b=j*pi/3
            vs.append(((r+t*cos(b))*cos(a),(r+t*cos(b))*sin(a),t*sin(b)))
            v=6*i+j;k=6*i+(j+1)%6
            fs.append([v,(v+6)%(6*n),(k+6)%(6*n),k])
    mesh('Filigree',vs,fs,color,pos,rot)
def box(pos,size,color,bevel=.03,rot=(0,0,0)):
    vs=[(x*size[0]/2,y*size[1]/2,z*size[2]/2) for x in [-1,1] for y in [-1,1] for z in [-1,1]]
    fs=[[0,1,3,2],[4,5,7,6],[0,4,5,1],[2,3,7,6],[0,4,6,2],[1,5,7,3]]
    mesh('Carving',vs,fs,color,pos,rot,bevel=min(bevel,min(size)*.4),smooth=False)
def jewel(at,size,mat):
    lathe('Crystal',[(-.48*size,.05*size),(-.08*size,.95*size),(.06*size,size),(.48*size,.58*size)],mat,at,(pi/2,0,0),8,False)

# Three friendly wisp variants share a rig. The skin tint is supplied per hiding place.
part('spirit')
lathe('Floating hem',[(-.69,.07),(-.89,.67),(-.94,.91),(-.85,1.02),(-.57,.93),(-.2,.96),(.19,.98),(.46,.92),(.69,.78),(.86,.57),(.97,.31),(1,.04)],'snow',sides=42,wave=True)
for s in (-1,1):
    ball((s*.59,-.17,.771),(.175,.09,.049),'pink',(0,s*.65,0))
part('eyes')
for s in (-1,1):
    ball((s*.353,.087,.918),(.17,.235,.087),'iris',(0,s*.32,0),16)
    ball((s*.35-.04,.159,1.011),(.054,.059,.03),'spark',n=10)
    ball((s*.35+.046,.032,1.012),(.026,.024,.019),'sky',n=8)
part('smile')
ball((0,-.164,.977),(.124,.122,.046),'midnight')
ball((0,-.21,1.012),(.084,.051,.02),'pink')
part('fin')
ball((.132,-.048,0),(.35,.19,.246),'snow',(0,0,.25),16)
part('crown',(-3,0,0))
lathe('Crown base',[(0,.55),(.09,.58),(.26,.6),(.36,.64)],'gold')
ring((0,.04,0),.56,.065,'light',(pi/2,0,0))
for j in range(6):
    a=j*pi/3
    lathe('Tip',[(.25,.286),(.63,.042)],'gold',(.49*sin(a),0,.49*cos(a)),(.13*cos(a),0,-.13*sin(a)),6,False)
    ball((.57*sin(a),.64,.57*cos(a)),(.093,)*3,'light',n=8)
jewel((0,.255,.659),.18,'ruby')
part('wizard',(3,0,0))
ball((0,.04,0),(1.04,.101,.92),'grape',n=22)
lathe('Bent witch hat',[(0,.72),(.32,.61),(.59,.45,.04),(.88,.33,.16),(1.09,.192,.36),(1.15,.11,.62),(1.02,.026,.85)],'plum',sides=18)
lathe('Hat band',[(.1,.724),(.32,.649)],'ink')
ring((0,.125,0),.71,.037,'gold',(pi/2,0,0))
box((0,.244,.696),(.33,.32,.076),'gold',.03,(0,0,pi/4))
jewel((0,.25,.77),.146,'sky')
ball((.87,.96,0),(.11,.14,.11),'gold')
part('ranger',(5,0,0))
ball((0,.09,0),(.98,.143,.79),'pine',(0,0,-.1),18)
lathe('Emerald beret',[(.04,.68),(.4,.70),(.64,.51,.13),(.68,.09,.25)],'jade')
ring((0,.20,0),.713,.067,'gold',(pi/2,0,0))
ball((-.54,.68,.32),(.20,.62,.091),'cream',(0,.2,.65),16)
box((-.46,.571,.412),(.045,1.02,.04),'gold',.012,(0,0,.65))
jewel((-.26,.256,.73),.183,'ruby')
# The brass cage swings on its own pivot. The claw and paw can follow the pounce independently.
part('paw',(0,3.1,0))
ball((0,.31,-.3),(.77,.68,.62),'grape',n=18)
ring((0,.22,0),.657,.122,'gold',(1.06,0,0))
ball((0,.04,.12),(.71,.63,.52),'paw',n=18)
for i in (-1,0,1):
    ball((i*.449,-.23+.095*abs(i),.40),(.317,.392,.343),'toe',n=16)
    lathe('Ivory claw',[(-.76,.012,.14),(-.62,.11,.065),(-.44,.135,.02),(-.31,.06)],'cream',(i*.459,.07*abs(i),.45),(0,0,i*.09),12)
part('lantern',(-2,4.4,0))
ring((0,-.24,0),.27,.051,'gold')
lathe('Lantern crown',[(-.93,.73),(-.78,.73),(-.73,.58),(-.57,.36),(-.51,.31),(-.42,.19),(-.4,.08)],'gold',sides=8,smooth=False)
lathe('Lantern base',[(-2.33,.09),(-2.16,.44),(-2.05,.56),(-2,.67),(-1.86,.67),(-1.8,.46)],'bronze',sides=8,smooth=False)
for h,r in [(-.84,.7),(-1.92,.64)]:
    ring((0,h,0),r,.067,'light',(pi/2,0,0),16)
for i in range(6):
    a=pi*(i+.5)/3
    box((cos(a)*.56,-1.385,sin(a)*.56),(.075,1.055,.075),'gold',.018)
ball((0,-1.388,0),(.43,.565,.43),'mist',n=16)
jewel((0,-2.29,0),.17,'sky')
part('key',(2,4.4,0))
for x,y in [(0,-.29),(-.269,-.51),(.269,-.51)]:
    ring((x,y,0),.254,.086,'light')
jewel((0,-.5,.079),.154,'ruby')
lathe('Key shaft',[(-2.46,.03),(-2.34,.122),(-2.22,.105),(-1.1,.105),(-1.07,.18),(-.95,.18),(-.93,.134),(-.86,.117),(-.765,.215),(-.705,.21),(-.696,.1),(-.56,.085)],'gold',sides=14)
for i,w in enumerate([.48,.305,.5]):
    box((w/2,-2.23+.202*i,0),(w,.141,.19),'light')
part('coin',(5,4,0))
lathe('Doubloon',[(-.09,.91),(-.05,1),(.05,1),(.09,.91)],'gold',rot=(pi/2,0,0),sides=18)
ring((0,0,.09),.787,.069,'light',n=18)
box((0,0,.15),(.69,.69,.11),'light',.027,(0,0,pi/4))
jewel((0,0,.213),.31,'violet')
# Hinged, jewel-studded strongbox. The local origin of the lid is its brass rear hinge.
part('chest',(0,-3.65,0))
box((0,-1.23,0),(4.06,.21,2.34),'bronze',.07)
box((0,-1.12,0),(4.15,.14,2.42),'gold')
box((0,-.65,-1.03),(3.94,1.14,.16),'wood')
box((0,-.67,1.03),(3.96,1.16,.21),'grape')
for j in range(4):
    box((0,-.96+j*.272,1.136),(3.84,.24,.07),['plum','ink'][j%2])
for s in (-1,1):
    box((s*1.89,-.63,0),(.21,1.18,2.2),'wood')
    for a in (-1,1):
        box((s*1.89,-.66,a*1.092),(.26,1.2,.259),'gold',.061)
        ball((s*1.75,-1.32,a*.875),(.236,.23,.21),'gold')
    box((s*2.016,-.04,0),(.14,.153,2.29),'gold')
    for x in (s*1.45,s*.93):
        box((x,-.65,1.204),(.18,1.12,.104),'gold',.029)
        for y in (-.276,-.91):
            ball((x,y,1.272),(.059,)*3,'light',n=8)
    box((s*1.9,-.65,0),(.194,.95,.985),'plum')
    ring((s*2.07,-.695,0),.337,.066,'gold',(0,pi/2,0))
    box((s*1.19,-.6,1.22),(.33,.33,.097),'gold',.025,(0,0,pi/4))
    jewel((s*1.19,-.6,1.28),.166,'sky')
for z in (-1.16,1.16):
    box((0,-.034,z),(4.17,.157,.181),'light',.038)
box((0,-.121,0),(3.75,.064,2.11),'gold')
for i in range(18):
    ball((1.58*cos(i*2.39)*(i/18)**.5,-.072,.95*sin(i*2.39)*(i/18)**.5),(.34,.111,.30),'light' if i%2 else 'gold',n=8)
box((0,-.32,1.233),(1.03,1.03,.19),'bronze',.076,(0,0,pi/4))
box((0,-.32,1.31),(.92,.92,.22),'gold',.076,(0,0,pi/4))
ring((0,-.32,1.47),.386,.074,'light')
ball((0,-.32,1.45),(.34,.34,.12),'midnight',n=20)
ball((0,-.214,1.57),(.14,.14,.04),'gold')
box((0,-.413,1.57),(.156,.241,.073),'gold')
part('lid',(0,-3.65,-1.13))
for i in range(12):
    a=(i+.5)*pi/12
    box((0,1.12*sin(a),1.13+1.12*cos(a)),(3.94,.289,.14),'wood' if i%2 else 'plum',.025,(-a,0,0))
for s in (-1,1):
    arc=[(x,1.12*sin(i*pi/12),1.12*cos(i*pi/12)) for x in (-.079,.079) for i in range(13)]
    fs=[list(range(13)),list(range(13,26))[::-1]]+[[i,(i+1)%13,13+(i+1)%13,13+i] for i in range(13)]
    mesh('Rounded end cap',arc,fs,'grape',(s*1.92,0,1.13),smooth=False)
    for x in (s*1.45,s*.93,s*1.94):
        for i in range(12):
            a=(i+.5)*pi/12
            box((x,1.175*sin(a),1.13+1.175*cos(a)),(.19,.32,.128),'gold',.022,(-a,0,0))
        for i in range(1,12,3):
            a=i*pi/12
            ball((x,1.241*sin(a),1.13+1.24*cos(a)),(.056,)*3,'light',n=8)
box((0,.111,2.335),(4.10,.172,.166),'gold')
for x in (-.61,0,.61):
    box((x,.564,2.18),(.355,.36,.13),'light',.04,(-.44,0,pi/4))
    jewel((x,.608,2.28),.189,'ruby' if x<0 else 'jade' if x>0 else 'sky')

# Burgundy velvet inside the lid and a row of studs on the inner frame.
box((0,.063,1.13),(3.78,.098,2.18),'wine',.03)
for j in range(9):
    box(((j-4)*.398,.006,1.13),(.377,.069,2.067),'felt' if j%2 else 'wine',.032)
    for z in (.163,2.10):
        ball(((j-4)*.398,-.043,z),(.057,)*3,'light',n=8)
for z in (.015,2.246):
    box((0,0,z),(3.89,.14,.089),'gold',.017)
# Compact stream: signed XYZ (1/5000 unit), signed normals, sRGB + finish, 16-bit indices.
enc=lambda data:base64.b64encode(data).decode()
pack={}
for key,(verts,index) in batches.items():
    assert len(verts)%13==0 and max(index)<65536
    pack[key]=[enc(verts),enc(struct.pack('<%sH'%len(index),*index))]
(OUT/'cast.json').write_text(json.dumps(pack,separators=(',',':')),encoding='ascii')
print('Baked',len(pack),'parts',sum(len(v[1])//3 for v in batches.values()),'faces')
bpy.ops.object.select_all(action='DESELECT')
for space in bpy.context.screen.areas if bpy.context.screen else []:
    if space.type=='VIEW_3D': space.spaces.active.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
if os.environ.get('MANOR_BLEND'):
    bpy.ops.wm.save_as_mainfile(filepath=os.environ['MANOR_BLEND'],compress=True)
