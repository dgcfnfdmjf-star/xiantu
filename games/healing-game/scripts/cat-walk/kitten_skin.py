"""Build the shared, neck-down playable kitten skin. Run with blender -b -P this_file.

A ring on a limb and the corresponding opening in the torso are the same edges.
Subdivision rounds the junction and interpolates its bone weights. The seated
skeleton uses glTF coordinates (+Y up). Each paw ends at the ground plane.
"""
from pathlib import Path
import math
import struct
import sys

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'assets/cats'
SIDES = 24
BONES = ['Body', 'FrontUpperL', 'FrontLowerL', 'FrontPawL', 'RearUpperL',
         'RearLowerL', 'RearAnkleL', 'RearPawL', 'FrontUpperR', 'FrontLowerR',
         'FrontPawR', 'RearUpperR', 'RearLowerR', 'RearAnkleR', 'RearPawR',
         'TailRoot', 'TailMid', 'TailTip']
# height, lateral radius, depth radius, forward center, from the seated sculpt.
PROFILE = [
    (.029,.059,.057,-.042), (.059,.105,.092,-.045), (.098,.145,.118,-.046),
    (.145,.171,.136,-.047), (.198,.183,.145,-.046), (.253,.185,.146,-.042),
    (.302,.177,.140,-.035), (.352,.159,.130,-.020), (.398,.145,.121,-.007),
    (.445,.143,.127,.001), (.476,.134,.127,.007),
]
# Neutral side-on walking pose used to shape the hind leg around the stifle
# and hock. The shipped walk provides its actual transforms at every phase.
def affine(pivot, target, angle):
    c,s=math.cos(angle),math.sin(angle)
    m=np.eye(4)
    m[:3,:3]=((1,0,0),(0,c,-s),(0,s,c))
    m[:3,3]=target-m[:3,:3]@pivot
    return m

body_matrix=affine(np.array([0,.235,-.047]),np.array([0,.355,-.114]),math.radians(63.5))
reference_bones={name:body_matrix for name in BONES}
for side,sgn in [('L',-1),('R',1)]:
    # Mid-stance shoulder, elbow and pad from the authored clip. A foreleg
    # attaches to a chest that pitches forward by 63.5 degrees when it stands.
    for name,rest,walk,rotation in [
            ('FrontUpper',(.076,.360,.105),(.056,.336,.113),.38),
            ('FrontLower',(.076,.210,.114),(.076,.200,.069),-.15),
            ('FrontPaw',(.077,.044,.165),(.086,.044,.136),0)]:
        pivot=np.array(rest)*[sgn,1,1]
        target=np.array(walk)*[sgn,1,1]
        reference_bones[name+side]=affine(pivot,target,rotation)
    rest=np.array([[sgn*.137,.230,-.060],[sgn*.137,.210,.070],
                   [sgn*.162,.070,-.050],[sgn*.162,.064,.027],[sgn*.162,.045,.054]])
    walk=np.array([[sgn*.118,.336,-.165],[sgn*.119,.225,-.095],
                   [sgn*.120,.113,-.241],[sgn*.120,.064,-.191],[sgn*.120,.045,-.164]])
    for j,name in enumerate(['RearUpper','RearLower','RearAnkle','RearPaw']):
        a,b=rest[j+1]-rest[j],walk[j+1]-walk[j]
        turn=math.atan2(b[2],b[1])-math.atan2(a[2],a[1])
        if name=='RearPaw': turn=0
        reference_bones[name+side]=affine(rest[j if j<3 else 4],walk[j if j<3 else 4],turn)

# Ring centres and radii in that same pose, with room through both bends.
WALK_REAR = [
    (.164,.300,-.143,.067,.085),(.163,.272,-.126,.067,.080),
    (.155,.245,-.111,.063,.070),(.147,.221,-.110,.056,.058),
    (.137,.205,-.127,.050,.052),(.130,.186,-.157,.044,.048),
    (.126,.162,-.185,.040,.041),(.123,.139,-.208,.037,.037),
    (.122,.116,-.217,.034,.034),(.122,.094,-.213,.033,.033),
    (.121,.075,-.197,.035,.035),(.120,.055,-.178,.041,.036),
    (.120,.044,-.153,.050,.042),(.120,.042,-.130,.048,.040),
    (.120,.041,-.111,.034,.030),(.120,.041,-.100,.016,.016),
]

verts, faces, weights, reference = [], [], [], []
relaxation = {}
def vertex(p, w, walking=None):
    if walking is None:
        m=sum(weight*reference_bones[bone] for bone,weight in w.items())
        walking=m[:3,:3]@p+m[:3,3]
    reference.append(walking)
    verts.append(tuple(p))
    weights.append(w)
    return len(verts)-1

def stitch(a, b):
    for i in range(len(a)):
        j = (i+1) % len(a)
        faces.append((a[i], a[j], b[j], b[i]))

def torso(row, col):
    return row*SIDES + col % SIDES

for y, rx, rz, z in PROFILE:
    for i in range(SIDES):
        a = math.tau*i/SIDES
        point=np.array([rx*math.sin(a),y,z+rz*math.cos(a)])
        # Capsule distance supplies a five-centimetre falloff into the chest,
        # including torso vertices above and beside the shoulder opening.
        anchor=np.array([.086,.342,.105])
        segment=np.array([-.004,.066,-.025])
        local=point.copy()
        local[0]=abs(local[0])
        t=np.clip(np.dot(local-anchor,segment)/np.dot(segment,segment),0,1)
        distance=np.linalg.norm(local-anchor-t*segment)
        fade=np.clip(1-(distance-.018)/.062,0,1)
        arm=.35*fade*fade*(3-2*fade)
        vertex(point,{'Body':1-arm,'FrontUpper'+('L' if point[0]<0 else 'R'):arm})

# Rectangles in the torso's ring grid. Their perimeter survives as the root loop.
openings = [('Front', 1, 5, 7, 9), ('Front', -5, -1, 7, 9),
            ('Rear', 5, 10, 2, 6), ('Rear', -10, -5, 2, 6),
            ('Tail', 11, 13, 3, 5)]
def in_opening(row, col):
    return any(lo <= row < hi and (col-start) % SIDES < end-start
               for _,start,end,lo,hi in openings)

for row in range(len(PROFILE)-1):
    for col in range(SIDES):
        if not in_opening(row,col):
            faces.append((torso(row,col),torso(row,col+1),torso(row+1,col+1),torso(row+1,col)))
faces.append(tuple(torso(0,i) for i in reversed(range(SIDES))))

def perimeter(start,end,lo,hi):
    return ([torso(lo,c) for c in range(start,end)] +
            [torso(r,end) for r in range(lo,hi)] +
            [torso(hi,c) for c in range(end,start,-1)] +
            [torso(r,start) for r in range(hi,lo,-1)])

def unit(p):
    return p / np.linalg.norm(p)

# center x,y,z, cross-section half-width and depth, weights. The transition
# through the wrist is part of the forearm. The terminal rings turn forward
# and flatten into a soft sole while remaining on the paw bone.
FRONT = [
    (.093,.314,.112,.058,.059,{'Body':.28,'FrontUpper':.72}),
    (.088,.276,.116,.053,.055,{'FrontUpper':.96,'FrontLower':.04}),
    (.083,.230,.116,.048,.051,{'FrontUpper':.69,'FrontLower':.31}),
    (.081,.198,.121,.045,.049,{'FrontUpper':.34,'FrontLower':.66}),
    (.080,.163,.128,.043,.047,{'FrontUpper':.06,'FrontLower':.94}),
    (.079,.130,.140,.042,.045,{'FrontLower':.96,'FrontPaw':.04}),
    (.078,.099,.149,.043,.044,{'FrontLower':.64,'FrontPaw':.36}),
    (.078,.072,.155,.047,.043,{'FrontLower':.19,'FrontPaw':.81}),
    (.078,.050,.167,.052,.047,{'FrontPaw':1}),
    (.078,.041,.188,.055,.041,{'FrontPaw':1}),
    (.078,.040,.208,.049,.037,{'FrontPaw':1}),
    (.078,.040,.224,.035,.028,{'FrontPaw':1}),
    (.078,.040,.233,.018,.017,{'FrontPaw':1}),
]
# The hip folds forward to the stifle, back to the hock, then into the foot.
# Give the fore/aft turns their own rings. The walk clip already articulates
# these four bones independently; its legacy rigid haunch is unnecessary here.
REAR = [
    (0.193,0.175,-0.048,0.072,0.096,{'Body':.40,'RearUpper':.60}),
    (0.192,0.150,-0.054,0.072,0.089,{'RearUpper':.88,'Body':.12}),
    (0.189,0.130,-0.054,0.068,0.080,{'RearUpper':.80,'RearLower':.20}),
    (0.185,0.113,-0.051,0.063,0.070,{'RearUpper':.53,'RearLower':.47}),
    (0.181,0.098,-0.046,0.059,0.063,{'RearUpper':.20,'RearLower':.80}),
    (0.177,0.084,-0.038,0.055,0.057,{'RearLower':.96,'RearAnkle':.04}),
    (0.172,0.071,-0.027,0.051,0.052,{'RearLower':.76,'RearAnkle':.24}),
    (0.169,0.060,-0.015,0.048,0.047,{'RearLower':.38,'RearAnkle':.62}),
    (0.166,0.051,-0.001,0.047,0.043,{'RearLower':.07,'RearAnkle':.93}),
    (0.164,0.045,0.015,0.047,0.041,{'RearAnkle':.85,'RearPaw':.15}),
    (0.163,0.041,0.031,0.051,0.040,{'RearAnkle':.42,'RearPaw':.58}),
    (.162,.040,.048,.056,.040,{'RearPaw':1}),
    (.162,.040,.074,.057,.040,{'RearPaw':1}),
    (.162,.040,.098,.049,.037,{'RearPaw':1}),
    (.162,.040,.116,.033,.028,{'RearPaw':1}),
    (.162,.040,.126,.016,.015,{'RearPaw':1}),
]
TAIL = [
    (.084,.151,-.165,.051,.052,{'Body':.67,'TailRoot':.33}),
    (.151,.134,-.139,.044,.046,{'Body':.22,'TailRoot':.78}),
    (.209,.107,-.121,.040,.042,{'TailRoot':1}),
    (.259,.078,-.061,.037,.038,{'TailRoot':.88,'TailMid':.12}),
    (.285,.055,.005,.034,.036,{'TailRoot':.62,'TailMid':.38}),
    (.294,.044,.082,.032,.034,{'TailRoot':.20,'TailMid':.80}),
    (.288,.038,.155,.030,.032,{'TailMid':1}),
    (.269,.036,.215,.028,.030,{'TailMid':.72,'TailTip':.28}),
    (.232,.037,.259,.026,.028,{'TailMid':.32,'TailTip':.68}),
    (.192,.039,.279,.024,.026,{'TailTip':1}),
    (.151,.044,.278,.022,.024,{'TailTip':1}),
    (.123,.051,.263,.020,.022,{'TailTip':1}),
    (.111,.057,.242,.015,.017,{'TailTip':1}),
    (.108,.059,.232,.008,.010,{'TailTip':1}),
]

for kind,start,end,lo,hi in openings:
    root = perimeter(start,end,lo,hi)
    relaxation.update((v,.56) for v in root)
    side = -1 if start < 0 else 1
    knots = {'Front':FRONT,'Rear':REAR,'Tail':TAIL}[kind]
    points = np.array([[x*side,y,z] for x,y,z,*_ in knots])
    prev = root
    root_center = np.mean([verts[v] for v in root],axis=0)
    if kind=='Rear':
        walk_points=np.array([[x*side,y,z] for x,y,z,*_ in WALK_REAR])
        walk_root=body_matrix[:3,:3]@root_center+body_matrix[:3,3]
    last_axis = None
    for j,(_,_,_,rx,rz,groups) in enumerate(knots):
        prev_center = points[j-1] if j else root_center
        next_center = points[min(j+1,len(points)-1)]
        direction = unit(next_center-prev_center)
        hint = (np.array([0.,1.,0.]) if kind=='Tail' else np.array([1.,0.,0.]))
        axis = unit(hint-direction*np.dot(hint,direction))
        across = np.cross(direction,axis)
        # The opening faces outwards. Continue around it in the same order,
        # choosing the seam phase once to minimise the collar's total stretch.
        if last_axis is None:
            offsets = np.array([verts[v] for v in root])-root_center
            def fit(par):
                sign,shift=par
                angles=sign*np.arange(len(root))*math.tau/len(root)+shift
                ring=np.outer(np.cos(angles)*rx,axis)+np.outer(np.sin(angles)*rz,across)
                return np.sum((ring-offsets)**2)
            sign,shift=min([(s,a*math.tau/len(root)) for s in [1] for a in range(len(root))],key=fit)
        last_axis=axis
        w={b+('L' if side<0 else 'R') if b.startswith(('Rear','Front')) else b:v for b,v in groups.items()}
        if kind=='Rear':
            prev_walk=walk_points[j-1] if j else walk_root
            tangent=unit(walk_points[min(j+1,len(points)-1)]-prev_walk)
            walk_axis=unit(np.array([1.,0.,0.])-tangent*tangent[0])
            walk_across=np.cross(tangent,walk_axis)
        ring=[]
        for i in range(len(root)):
            angle=sign*i*math.tau/len(root)+shift
            p=points[j]+axis*(rx*math.cos(angle))+across*(rz*math.sin(angle))
            # Pad thickness is anchored at the sole during every foot rotation.
            p[1]=max(.0012,p[1])
            walking=None
            if kind=='Rear':
                wr,wd=WALK_REAR[j][3:]
                walking=walk_points[j]+wr*math.cos(angle)*walk_axis+wd*math.sin(angle)*walk_across
                walking[1]=max(.0012,walking[1])
            ring.append(vertex(p,w,walking))
        if j<3:
            relaxation.update((v,(.62,.44,.20)[j]) for v in ring)
        stitch(prev,ring)
        prev=ring
    faces.append(tuple(prev))

# Fair the armpit and groin in both poses before subdivision. Two sides of
# every junction participate in the same neighborhood; the neck and soles are
# anchors. This removes the inward turn where a lateral opening becomes a leg.
neighbors=[set() for _ in verts]
for face in faces:
    for a,b in zip(face,face[1:]+face[:1]):
        neighbors[a].add(b)
        neighbors[b].add(a)
# Fair the weights with the cage. Otherwise two neighboring points in the
# armpit can land almost together while retaining very different influences.
front_collar={i:amount for i,amount in relaxation.items()
              if any(b.startswith('Front') for j in neighbors[i]|{i} for b in weights[j])}
for _ in range(6):
    previous=weights.copy()
    for i,amount in front_collar.items():
        adjacent=neighbors[i]
        bones=set(previous[i]).union(*(previous[j] for j in adjacent))
        weights[i]={b:(1-amount)*previous[i].get(b,0)
                    + amount*sum(previous[j].get(b,0) for j in adjacent)/len(adjacent)
                    for b in bones}
for vertices in (verts, reference):
    for _ in range(6):
        current=np.array(vertices)
        for i,amount in relaxation.items():
            vertices[i]=(1-amount)*current[i]+amount*np.mean(current[list(neighbors[i])],axis=0)

# Subdivide once in Blender. A separate interpolated scalar recovers the neck
# boundary, which is stitched to the original atlas-mapped head when loaded.
mesh=bpy.data.meshes.new('Continuous kitten coat')
mesh.from_pydata(verts,[],faces)
walk_attr=mesh.attributes.new(name='Walking reference',type='FLOAT_VECTOR',domain='POINT')
walk_attr.data.foreach_set('vector',np.asarray(reference,dtype=np.float32).ravel())
obj=bpy.data.objects.new(mesh.name,mesh)
bpy.context.collection.objects.link(obj)
for bone in BONES:
    group=obj.vertex_groups.new(name=bone)
    for i,w in enumerate(weights):
        if bone in w:
            group.add([i],w[bone],'REPLACE')
collar=obj.vertex_groups.new(name='NeckRim')
collar.add([torso(len(PROFILE)-1,c) for c in range(SIDES)],1,'REPLACE')
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
mod=obj.modifiers.new('Round the shared junctions','SUBSURF')
mod.levels=1
bpy.ops.object.modifier_apply(modifier=mod.name)
mod=obj.modifiers.new('Playable triangle budget','DECIMATE')
mod.ratio=.33
bpy.ops.object.modifier_apply(modifier=mod.name)
mesh=obj.data
# Make face winding consistent even at the closed tips and both mirrored roots.
import bmesh
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
rim_coords={tuple(v.co) for v in bm.verts if v.is_boundary}
bm.to_mesh(mesh)
bm.free()
mesh.update()
mesh.calc_loop_triangles()
p=np.array([v.co[:] for v in mesh.vertices])
n=np.array([v.normal[:] for v in mesh.vertices])
tri=np.array([t.vertices[:] for t in mesh.loop_triangles],dtype='<u2')
joint=np.zeros((len(p),4),dtype=np.uint8)
skin=np.zeros_like(joint)
walk=np.array([item.vector[:] for item in mesh.attributes['Walking reference'].data])
# The reference normal and point must experience the same weighted transform.
# Invert it once here; drawing then uses the original GLB animation unchanged.
faces_normal=np.cross(walk[tri[:,1]]-walk[tri[:,0]],walk[tri[:,2]]-walk[tri[:,0]])
walk_normal=np.zeros_like(walk)
for col in tri.T:
    np.add.at(walk_normal,col,faces_normal)
walk_normal/=np.maximum(np.linalg.norm(walk_normal,axis=1)[:,None],1e-12)
walk_bind=np.zeros_like(walk)
rim=[]
for v in mesh.vertices:
    groups={obj.vertex_groups[g.group].name:g.weight for g in v.groups}
    groups.pop('NeckRim',None)
    if tuple(v.co) in rim_coords:
        rim.append(v.index)
    influences=sorted(((w,BONES.index(name)) for name,w in groups.items() if w>0),reverse=True)[:4]
    amount=np.array([w for w,_ in influences])*255/sum(w for w,_ in influences)
    packed=np.floor(amount).astype(int)
    packed[np.argsort(packed-amount)[:255-packed.sum()]]+=1
    joint[v.index,:len(packed)]=[b for _,b in influences]
    skin[v.index,:len(packed)]=packed
    m=sum(value/255*reference_bones[BONES[index]] for value,(_,index) in zip(packed,influences))
    # Decimation can collapse a point off its interpolated reference. Preserve
    # exact planted soles and unmodified areas outside the hip and lower leg.
    leg=sum(value for value,(_,i) in zip(packed,influences) if BONES[i].startswith(('Rear','Front')))/255
    amt=min(1,leg*6)
    pos=np.linalg.solve(m[:3,:3],walk[v.index]-m[:3,3])
    walk_bind[v.index]=p[v.index]*(1-amt)+pos*amt
    normal=np.linalg.solve(m[:3,:3],walk_normal[v.index])
    walk_normal[v.index]=unit((1-amt)*n[v.index]+amt*unit(normal))
assert len(rim)>=12
rim.sort(key=lambda i:math.atan2(p[i,0],p[i,2]-.014))

# Use the exact brush palette and washes already baked into the face atlas.
# The four-byte rig data and these pigments are shared by all clones. White and
# glow are still painted by cat-coats.js in these same seated coordinates.
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cap_texture import coat_painter
xyz=p[:,[0,2,1]].copy()
xyz[:,1]*=-1
normals=n[:,[0,2,1]].copy()
normals[:,1]*=-1
paint=coat_painter()
tail_points=[(x,-z,y) for x,y,z,*_ in TAIL]
colors=[np.rint(255*paint(xyz,normals,kind,tail_points)).astype(np.uint8)
        for kind in ('orange','calico','black','tabby')]
path=ASSETS/'kitten-skin.bin'
with path.open('wb') as f:
    f.write(struct.pack('<4s3H',b'KSK2',len(p),len(tri),len(rim)))
    for a in (np.rint(p*32767).astype('<i2'),np.rint(walk_bind*32767).astype('<i2'),joint,skin,tri,np.array(rim,'<u2'),np.rint(walk_normal*127).astype(np.int8),*colors):
        f.write(a.tobytes())
print('Kitten skin:',len(p),'vertices,',len(tri),'triangles,',path.stat().st_size,'bytes')
