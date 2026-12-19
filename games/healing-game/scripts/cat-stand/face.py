"""Rounded head, ears and free-standing eyeballs. Units are local to Head."""
import numpy as np
from master import tube, bind, SEAT_HEAD


def profile(kind):
    h = bind(kind)['FrontUpper.L'][1]/.74
    # Horizontal sections from chin to crown. A lower equator creates cheeks.
    y = np.array([-1,-.91,-.76,-.56,-.31,-.10,.15,.40,.63,.81,.94,1])
    width = np.array([0,.49,.75,.92,.988,1,.981,.922,.79,.595,.36,0])
    if kind=='orange':
        # Add ten percent to the jowl, without inflating the whole cranium.
        width[1:4] *= [1.1,1.1,1.08]
    depth = np.array([0,.52,.78,.92,.99,1,.985,.93,.79,.60,.35,0])
    z = np.array([.022,.020,.017,.013,.008,.003,0,-.003,-.006,-.009,-.011,-.012])
    return np.column_stack([.4*h*y,.48*h*width,.398*h*depth,z])


def rings(rows,n):
    # Turn the UV cut away from the face. +Z is the midpoint of each row.
    p,f,uv = tube([([0,y,z],[0,0,-d],[-w,0,0]) for y,w,d,z in rows],n)
    return p,f,uv


def shapes(kind):
    origin = np.array(bind(kind)['Head'])
    def piece(name,mesh):
        p,f,uv = mesh
        return name,p+origin,p+SEAT_HEAD,f,uv

    yield piece('Head',rings(profile(kind),20))
    height = .8*bind(kind)['FrontUpper.L'][1]/.74
    width = height*1.2
    diameter = .24*width
    ear = .38*height*(1.08 if kind=='black' else 1)
    for side,sign in [('L',-1),('R',1)]:
        base = .266*width
        rows = [(height*.245+ear*t,w*width,d*width,-.023-.013*t)
                for t,w,d in [(0,0,0),(.04,.134,.096),(.41,.162,.110),
                              (.73,.110,.078),(.931,.053,.041),(1,0,0)]]
        p,f,uv = rings(rows,8)
        p[:,0] += sign*(base+np.tan(np.radians(26))*(p[:,1]-rows[0][0]))
        yield piece('Ear.'+side,(p,f,uv))

        # Tilt each globe along the temple so the entire iris sits proud
        # of the cheek and the eye closes cleanly about its own equator.
        r = diameter/2
        # Concentric loops avoid the corners of a latitude/longitude
        # sphere at the silhouette. Pack the hidden back in the outer rim.
        p,f,uv = tube([([0,0,z*r],[w*r,0,0],[0,w*r,0]) for z,w in
                      [(-.69,0),(-.10,1),(.35,.92),(.59,.58),(.67,0)]],16)
        uv = np.round(.5 + .45*p[:,:2]/r,12)
        # Put the rear fan in a separate strip without reusing front UVs.
        rear = f[f[:,0]==0].copy()
        f = f[f[:,0]!=0]
        n = len(p)
        p = np.vstack([p,p[1:18]])
        uv[:,1] = .095+.9*uv[:,1]
        uv[0] = [.5,.005]
        uv = np.vstack([uv,np.column_stack([np.linspace(0,1,17),np.full(17,.084)])])
        rear[:,1:] += n-1
        f = np.vstack([f,rear])
        p[:,2] -= sign*.38*p[:,0]
        p += [sign*.925*diameter,-.042*height,.374*width]
        yield piece('Eye.'+side,(p,f,uv))

    nose = .15*diameter
    p,f,uv = rings([(y*height,w*nose,d*nose,.426*width) for y,w,d in
                    [(-.207,0,0),(-.188,.76,.63),(-.163,1,.83),(-.142,0,0)]],8)
    yield piece('Nose',(p,f,uv))
    for i in range(4):
        sign = 1 if i%2 else -1
        slope = .009 if i<2 else -.024
        p = np.array([[sign*x,y-.061+slope*t,z] for x,y,z,t in
                      [(.132,-.003,.148,0),(.132,.003,.148,0),
                       (.202,-.002,.133,.54),(.202,.003,.133,.54),(.257,0,.106,1)]])
        f = np.array([[0,2,1],[1,2,3],[2,4,3]])
        if sign==-1:
            f = f[:,::-1]
        yield piece('Whisker'+str(i),(p,f,np.array([[0,0],[0,1],[.5,0],[.5,1],[1,.5]])))
