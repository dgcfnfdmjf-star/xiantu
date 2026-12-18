"""Standing kitten in glTF metres: +Y up, +Z forward, paws on y=0."""
import numpy as np

KINDS = ('orange', 'calico', 'black', 'tabby')
SEAT_HEAD = np.array([0., .619, .080])

def bind(kind):
    h = .46
    lift = .04 * .34 if kind == 'black' else 0.
    shoulder = h + lift
    front = .182
    # Left and right shoulder and hip pivots live within the muscle volumes.
    joints = dict(Root=[0,0,0], Body=[0,.310+lift,-.04], Head=[0,.558+lift,.36],
                  Spine=[0,.330+lift,.054], Chest=[0,.327+lift,front],
                  Pelvis=[0,.328+lift,-.215], Neck=[0,.420+lift,.249])
    for side,sign in [('L',-1),('R',1)]:
        for name,x,y,z in [
            ('FrontUpper',.097, .74*shoulder, front),
            ('FrontLower',.096, .198+lift/2,.132),
            ('FrontPaw', .094,.047,.211),
            ('RearUpper',.115,.85*shoulder,-.215),
            ('Haunch',.127,.315+lift,-.225),
            ('RearLower',.129,.236+lift*.7,-.148),
            ('RearAnkle',.121,.123+lift*.3,-.284),
            ('RearPaw',.115,.045,-.209)]:
            joints[name+'.'+side] = [sign*x,y,z]
    joints.update(TailRoot=[0,.36+lift,.182-1.28*shoulder+.014], TailMid=[.026,.43+lift,-.565],
                  TailTip=[.08,.57+lift,-.60])
    assert len(joints) == 26
    return joints


def tube(rows, count):
    """Each row contains a centre and two radial vectors, oriented along travel."""
    vertices = [rows[0][0]]
    uv = [[.5, 0]]
    faces = []
    n = len(rows)-2
    for i, (centre, a, b) in enumerate(rows[1:-1]):
        for j in range(count+1):  # split only the UV meridian
            angle = (j % count) * (2*np.pi/count)
            vertices.append(np.array(centre) + np.cos(angle)*np.array(a) + np.sin(angle)*np.array(b))
            uv.append([j/count, (i+1)/(n+1)])
            if j == count:
                continue
            k = 1 + i*(count+1) + j
            if i == 0:
                faces.append([0,k+1,k])
            else:
                h = k-count-1
                faces += [[h,h+1,k],[k,h+1,k+1]]
            if i == n-1:
                faces.append([k,k+1,1+n*(count+1)])
    vertices.append(rows[-1][0])
    uv.append([.5,1])
    return np.asarray(vertices), np.asarray(faces), np.asarray(uv)


def normals(xyz, faces):
    # Share the tangent plane across both copies of each UV seam.
    _, index = np.unique(xyz, axis=0, return_inverse=True)
    index = index.reshape(-1)
    a,b,c = xyz[faces.T]
    cross = np.cross(b-a,c-a)
    out = np.zeros_like(xyz)
    for ii in faces.T:
        np.add.at(out,index[ii],cross)
    return (out/np.maximum(1e-10,np.linalg.norm(out,axis=1)[:,None]))[index]


def cross_y(x,y,z,rx,rz,down=False):
    return ([x,y,z], [rx,0,0], [0,0,rz if down else -rz])


def trunk(kind):
    # Withers and croup are level. A shallow quartic arch between them
    # leaves room for the transfer of weight between shoulder and pelvis.
    h = bind(kind)['FrontUpper.L'][1]/.74
    dz = .182-1.28*h
    # z, half breadth, top, underside, all relative to a .46 m kitten
    profile = [(dz,0,.318,.318), (dz+.009,.052,.367,.276),
               (dz+.034,.102,.410,.230), (dz+.075,.140,.440,.195),
               (-.265,.159,.457,.172),(-.215,.159,.460,.165),
               (-.16,.151,.462,.161),(-.10,.145,.464,.159),
               (-.04,.143,.4646,.158),(.016,.145,.4646,.155),
               (.075,.149,.463,.153),(.130,.150,.461,.155),
               (.182,.144,.460,.166),(.222,.135,.451,.185),
               (.254,.111,.438,.211),(.280,.082,.417,.239),
               (.297,.050,.386,.267),(.306,0,.332,.332)]
    # A separate, curled sitting shape. The matched loop order turns the
    # underside into the bib and the low spine into the seated lower back.
    seat = [(.013,0,-.047,-.047),(.017,.050,-.089,-.008),
            (.03,.082,-.115,.023),(.06,.118,-.143,.044),
            (.096,.149,-.159,.068),(.134,.173,-.167,.092),
            (.166,.186,-.168,.107),(.199,.194,-.163,.119),
            (.233,.202,-.153,.128),(.27,.194,-.142,.132),
            (.30,.187,-.132,.134),(.333,.182,-.124,.143),
            (.37,.174,-.115,.152),(.402,.164,-.103,.154),
            (.435,.154,-.094,.146),(.464,.138,-.084,.135),
            (.498,.105,-.058,.118),(.523,0,.038,.038)]
    walk = []
    for z,rx,top,bottom in profile:
        # Apply the girth key about the dorsal line, keeping H fixed.
        girth = {'orange':1.14, 'black':.90, 'calico':1.}.get(kind,1+.04*np.clip((z+.05)/.14,0,1))
        ry = (top-bottom)*.415*girth
        walk.append(([0,top-ry+h-.46,z],[rx*girth,0,0],[0,ry,0]))
    return walk, [cross_y(0,y,(lo+hi)/2,rx,(hi-lo)/2) for y,rx,lo,hi in seat]


def limbs(kind, side, rear):
    # Sagittal sections. Each hinge has proximal, pivot and distal rings.
    # x, height, forward position, lateral and sagittal radii in millimetres.
    if rear:
        walk = [(72,360,-215,0,0),(107,404,-224,37,49),(112,401,-221,61,77),
                (115,391,-215,72,94),(119,362,-211,85,112),(122,326,-203,91,117),
                (125,286,-187,87,110),(127,256,-165,77,93),(129,236,-156,64,78),
                (129,214,-164,56,69),(127,189,-196,49,64),(124,164,-233,45,57),
                (121,142,-267,41,50),(121,123,-281,39,46),(120,104,-269,38,45),
                (117,79,-245,41,49),(115,55,-221,35,38),(115,45,-209,0,0)]
        seat = [(83,229,-24,0,0),(129,255,-16,33,42),(133,251,-16,54,66),
                (136,243,-16,69,84),(138,227,-16,82,103),(140,201,-16,92,116),
                (141,170,-16,98,127),(141,144,-16,99,130),(141,122,-16,97,128),
                (141,103,-16,93,125),(142,86,-17,89,118),(143,69,-20,83,111),
                (145,52,-18,78,101),(149,35,-15,69,85),(153,21,-14,57,63),
                (159,19,7,46,41),(162,32,33,35,32),(162,45,54,0,0)]
    else:
        walk = [(65,340,171,0,0),(85,381,177,33,42),(92,364,180,57,67),
                (97,340,182,70,83),(99,306,174,73,86),(100,267,157,68,77),
                (98,224,140,60,66),(96,198,132,55,60),(96,175,141,50,56),
                (95,149,151,46,52),(94,124,165,43,49),(94,100,177,42,48),
                (94,81,187,44,48),(94,64,196,43,43),(94,47,211,0,0)]
        seat = [(81,305,77,0,0),(84,327,96,29,36),(86,311,103,42,48),
                (87,285,110,48,52),(87,258,117,50,54),(86,222,126,52,55),
                (86,200,132,54,56),(88,180,136,53,54),(89,158,139,51,52),
                (91,135,146,48,53),(92,114,152,47,57),(93,97,160,46,57),
                (94,82,164,48,59),(94,60,172,42,49),(94,49,178,0,0)]
    sign = -1 if side=='L' else 1
    def rows(values, stand):
        result = []
        for x,y,z,w,d in np.asarray(values)*.001:
            scale = {'orange':1.045,'calico':1,'black':.96,'tabby':1.02}[kind] if stand else 1
            if stand and kind=='black':
                y += .0136*np.clip((y-.05)/.29,0,1)
            result.append(cross_y(x*sign,y,z,w*scale,d*scale,True))
        return result
    return rows(walk,True),rows(seat,False)


def paw(kind, side, rear):
    side_sign = -1 if side=='L' else 1
    def shape(x,z):
        return [cross_y(x*side_sign,y,z+offset,rx,rz)
                for y,offset,rx,rz in [(.005,0,0,0),(.006,0,.047,.056),(.018,0,.062,.073),
                     (.041,0,.066,.078),(.067,-.005,.061,.071),(.088,-.014,.046,.051),
                     (.101,-.017,.026,.030),(.106,-.020,0,0)]]
    return (shape(.115,-.209),shape(.162,.054)) if rear else (shape(.094,.211),shape(.094,.178))


def tail(kind):
    from scipy.interpolate import CubicSpline
    lift = .0136 if kind=='black' else 0
    def curve(ctrl,axis):
        f = CubicSpline(np.linspace(0,1,len(ctrl)),ctrl)
        rows = []
        for t in np.linspace(0,1,21):
            origin = f(t)
            direction = f(t,1)/np.linalg.norm(f(t,1))
            b = np.cross(direction,axis)
            b /= np.linalg.norm(b)
            radius = .041-.015*t
            if t>.90:
                radius *= np.sqrt(max(0,1-((t-.90)/.1)**2))
            rows.append((origin,radius*np.cross(b,direction),radius*b))
        return rows
    standing = np.array([[0,.330,-.299],[0,.345,-.36],[.003,.366,-.432],
                         [.012,.388,-.503],[.026,.430,-.565],[.05,.49,-.599],
                         [.080,.57,-.6],[.096,.634,-.571],[.101,.667,-.526]])
    sitting = [[.092,.155,-.075],[.162,.142,-.115],[.230,.112,-.104],[.283,.082,-.025],
               [.291,.057,.096],[.273,.047,.217],[.201,.049,.284],[.131,.057,.280],[.111,.065,.242]]
    return curve(standing+[0,lift,0], [1,0,0]), curve(sitting, [0,1,0])


def charts(kind):
    result = []
    def add(name, n, shapes):
        pos, faces, uv = tube(shapes[0],n)
        seat = tube(shapes[1],n)[0]
        result.append((name,pos,seat,faces,uv))
    add('Torso',16,trunk(kind))
    lift = .0136 if kind=='black' else 0
    neck = [(325,180,0),(337,185,101),(363,197,124),(398,221,126),(432,252,122),
            (466,280,119),(501,309,116),(533,337,98),(548,347,0)]
    seated = [(338,18,0),(369,17,103),(394,22,121),(419,26,122),(441,30,120),
              (467,39,116),(495,51,110),(514,61,88),(534,64,0)]
    def collar(rows,dy):
        return [cross_y(0,.001*y+dy,.001*z,.001*r,.001*r) for y,z,r in rows]
    add('Neck',12,(collar(neck,lift),collar(seated,0)))
    for side in ('L','R'):
        for leg in ('Front','Rear'):
            add(leg+'.'+side,10,limbs(kind,side,leg=='Rear'))
            add(leg+'Paw.'+side,10,paw(kind,side,leg=='Rear'))
    add('Tail',9,tail(kind))
    return result


def details(kind):
    """Rounded fan of four toes, four small beans and a scalloped central pad."""
    from coat import COLOURS
    fur = (np.array(COLOURS[kind][:2])/255)**2.2
    pads = (np.array([146,91,109] if kind=='black' else [209,117,119])/255)**2.2
    for side in ('L','R'):
        for part in ('Front','Rear'):
            name = part+'Paw.'+side
            x,_,z = bind(kind)[name]
            dx = np.sign(x)*(.094 if part=='Front' else .162)-x
            dz = (.178 if part=='Front' else .054)-z
            def patch(rows,count,colour,palm=False):
                v,f,_ = tube([cross_y(x+ox,y,z+oz,w,d) for ox,y,oz,w,d in rows],count)
                if palm:
                    a = np.arange(count+1)*2*np.pi/count
                    v[1:-1] += (v[1:-1]-v[0])*np.column_stack([np.sin(3*a)*.1,0*a,np.sin(3*a)*.1])
                yield name,v,v+[dx,0,dz],f,colour
            for digit in [-1.5,-.5,.5,1.5]:
                u = digit*.027
                v = .042 if abs(digit)>1 else .055
                yield from patch([(u,y,v,w,d) for y,w,d in [
                    (.005,0,0),(.010,.019,.030),(.032,.024,.037),(.052,.019,.026),(.063,0,0)]],
                    7,fur[0]*.7+fur[1]*.3)
                yield from patch([(u,.001,v+.004,0,0),(u,.003,v+.004,.012,.017),
                                  (u,.012,v+.004,0,0)],7,pads)
            yield from patch([(0,.001,-.006,0,0),(0,.003,-.006,.035,.032),
                              (0,.020,-.006,0,0)],14,pads,True)


def blend_contacts(name, xyz, directions, seated):
    """Round the shoulder and haunch where their upper rings enter the coat.

    Transfer the local torso gradient to the cap. Taper along the limb so
    the elbow, stifle and lower legs keep their own moving highlights.
    """
    if not name.startswith(('Front.', 'Rear.', 'Neck')):
        return directions
    x,y,z = xyz.T
    if seated:
        if name=='Neck':
            return directions
        front = name.startswith('Front.')
        centre = [0,.25,-.005] if front else [0,.14,-.025]
        radius = [.195,.225,.144] if front else [.222,.188,.146]
        influence = (y-(.15 if front else .153))/(.118 if front else .092)
    else:
        front = name.startswith('Front.')
        if name=='Neck':
            centre,radius = [0,.34,.188],[.146,.146,.123]
            influence = (.435-y)/.075
        else:
            centre = [0,.328,.162 if front else -.221]
            radius = [.146,.138,.127 if front else .18]
            influence = (y-(.208 if front else .248))/.110
    influence = np.clip(influence,0,1)[:,None]
    influence = .96*influence**2*(3-2*influence)
    grad = (xyz-centre)/np.square(radius)
    grad /= np.linalg.norm(grad,axis=1)[:,None].clip(1e-9)
    out = directions*(1-influence)+grad*influence
    return out/np.linalg.norm(out,axis=1)[:,None].clip(1e-9)
