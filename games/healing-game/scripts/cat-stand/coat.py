"""Bake a single sRGB atlas. One guttered rectangle per island, including toes."""
import numpy as np
from PIL import Image
from face import profile

TILES = {'Head':(0,0,340,204), 'Torso':(0,204,200,196), 'Neck':(200,204,122,96),
         'Tail':(322,204,190,96), 'Nose':(0,466,72,46)}
for i,side in enumerate(('L','R')):
    TILES['Eye.'+side] = (340+i*86,0,86,104)
    TILES['Ear.'+side] = (340+i*86,104,86,100)
    for j,part in enumerate(('Front','Rear')):
        k = 2*i+j
        TILES[part+'.'+side] = (200+k*78,300,78,140)
        paw = part+'Paw.'+side
        TILES[paw] = (k*50,400,50,66)
        TILES['Whisker'+str(k)] = (72+k*32,466,32,46)
        for t,name in enumerate(['Toe'+str(n) for n in range(4)]+['Pad'+str(n) for n in range(4)]+['Palm']):
            TILES[paw+name] = (200+t*34,440+18*k,34,18)

# Spend most of the face's texels between the temples. Both eye islands
# similarly concentrate their samples on the visible half of the globe.
ANGLE = [0,.25,.5,.75,1]
FRONT = [0,.10,.50,.90,1]
SS = 3
WHITE = [255,246,235]
BASE = dict(orange=[244,184,114],calico=WHITE,tabby=[199,175,164],black=[43,42,50])
INK = dict(orange=[202,115,61],calico=[65,56,60],tabby=[111,83,78],black=[76,71,86])


def tile(name, uv):
    x,y,w,h = TILES[name]
    lo = np.array([x,y])+3
    span = np.array([w,h])-6
    coord = uv.copy()
    focus = name.startswith(('Head','Ear'))
    if focus:
        coord[:,0] = np.interp(coord[:,0],ANGLE,FRONT)
    v,u = np.mgrid[:h*SS,:w*SS]
    u,v = ((d+.5)/SS-3 for d in (u,v))
    u,v = np.clip(u/span[0],0,1),np.clip(v/span[1],0,1)
    if focus:
        u = np.interp(u,FRONT,ANGLE)
    return (lo+coord*span)/512,u,v


def smooth(d, edge=.024):
    a = np.clip(.5+d/(2*edge),0,1)
    return a*a*(3-2*a)


def calico(name,u,v):
    """Separate asymmetric orange and charcoal fields, with white between."""
    def spot(cx,cy,w,h):
        x = (u-cx+.5)%1-.5
        return 1-(x/w)**2-((v-cy)/h)**2+.11*np.cos(21*u+9*v)
    if name=='Head':
        return np.maximum(spot(.30,.82,.196,.39),spot(.95,.75,.16,.29)),spot(.72,.73,.184,.37)
    if name.startswith('Ear'):
        return (1+u,-2-u) if name.endswith('L') else (-2-u,1+u)
    if name=='Torso':
        return np.maximum(spot(.09,.64,.21,.25),spot(.37,.2,.16,.26)),np.maximum(spot(.42,.77,.16,.31),spot(.11,.29,.18,.19))
    if name=='Tail':
        return .66-abs(v-.50)*6,np.maximum(.21-v,v-.72)*5
    if name=='Neck':
        return spot(.45,.49,.22,.37),spot(.04,.10,.18,.52)
    if name.startswith('Rear.'):
        return (spot(.46,.21,.31,.26),-5-u) if name.endswith('L') else (-5-u,spot(.98,.28,.26,.19))
    if name=='Front.R':
        return spot(.99,.32,.22,.25),-5-u
    return -6-u,-6-u


def cutoffs(fields):
    # Set the 58/23/19 design by surface area, before painting facial details.
    # Sample the material fields over actual triangles, independent of UV density.
    orange,coal,areas = [],[],[]
    for name,xyz,_,tri,uv in fields:
        if name not in TILES or 'Pad' in name or 'Palm' in name or name.startswith(('Nose','Whisker','Eye')):
            continue
        a,b,c = xyz[tri.T]
        area = np.linalg.norm(np.cross(b-a,c-a),axis=1)/2
        # Uniform low-discrepancy barycentric samples.
        t = np.arange(128)+.5
        r,s = np.sqrt(t/128), (t*.61803398875)%1
        us,vs = np.einsum('tpc,sp->cts',uv[tri],np.stack([1-r,r*s,r*(1-s)],axis=1))
        o,k = calico(name,us,vs)
        orange.extend(o.ravel())
        coal.extend(k.ravel())
        areas.extend(np.repeat(area/128,128))
    o,k,w = map(np.asarray,[orange,coal,areas])
    def quantile(q,amount):
        order = np.argsort(-q)
        return q[order[np.searchsorted(w[order].cumsum(),w.sum()*amount)]]
    black = quantile(k,.19)
    ginger = quantile(np.where(k>black,-np.inf,o),.23)
    labels = np.where(k>black,2,np.where(o>ginger,1,0))
    print('calico surface coverage % (white, orange, charcoal)',np.round(np.bincount(labels,w)*100/w.sum(),2))
    return ginger,black


def paint(kind,name,u,v,cuts):
    col = np.zeros((*u.shape,3))+BASE[kind]
    ink,black,striped = INK[kind],kind=='black',kind in ('tabby','orange')
    def layer(rgb,alpha):
        nonlocal col
        col += (np.asarray(rgb)-col)*np.asarray(alpha)[...,None]
    if cuts:
        o,k = calico(name,u,v)
        layer([241,158,89],smooth(o-cuts[0],.036))
        layer(ink,smooth(k-cuts[1],.036))
    if name.startswith('Eye'):
        x,y = (u-.5)/.45, (v-.545)/.405
        r = np.hypot(x,y)
        iris = {'black':[255,185,65],'tabby':[146,174,160],'calico':[203,150,94],'orange':[126,178,160]}[kind]
        col[:] = [27,21,32]
        layer(iris,(.91 if black else .69)*smooth(.94-r,.05)*np.clip(.56-.53*y,0,1))
        layer([25,20,32],smooth((.69 if black else .79)-np.hypot(x,y-.07),.03))
        layer([116,102,131],.46*np.exp(-((x+.32)**2+(y-.52)**2)/.21))
        for cx,cy,radius in [(-.34,.39,.194),(.30,-.31,.084)]:
            layer([255,255,251],smooth(radius-np.hypot(x-cx,y-cy),.024))
        layer([33,24,34],np.maximum(smooth(r-.945,.049),smooth(.107-v,.014)))
    elif name=='Head':
        a = 2*np.pi*(u-.5)
        sections = profile(kind)
        h = sections[-1,0]
        y,w = [np.interp(v*11,np.arange(12),section)/h for section in sections.T[:2]]
        x = np.sin(a)*w
        front = smooth(1.52-abs(a),.14)
        # Broad milk-white muzzle that peaks between the eyes.
        if not cuts:
            bib = smooth(.26-.96*abs(x)+.10*x**2-y,.045)*front
            layer([72,65,78] if black else WHITE,bib*(.72 if black else 1))
        if striped:
            for i in [-1,0,1]:
                stripe = .072-.017*abs(i)-abs(x-i*(.26+.046*y))
                tip = .41+.078*abs(i)
                layer(ink,.81*front*smooth(.91-y,.06)*smooth(stripe-.08*np.maximum(0,1-(y-tip)*8)**2,.014)*smooth(y-tip,.024))
            if kind=='tabby':
                m = .41+.19*smooth(.15-abs(abs(x)-.13),.145)
                layer(ink,.85*front*smooth(.032-abs(y-m),.014)*smooth(.285-abs(x)))
            for j in range(2):
                layer(ink,.69*smooth(abs(a)-.94,.2)*smooth(1.90-abs(a),.35)*
                      smooth(.065-abs(y+.19+j*.18-.15*(abs(a)-1.12)),.028))
        blush = ((abs(x)-.816)/.204)**2+((y+.328)/.116)**2
        layer([253,127,142],(.78 if black else .75)*np.exp(-blush*.72)*front)
        # A narrow gradient under each cheek softens the plane into the jaw.
        if not black:
            layer([251,196,174],.23*np.exp(-((abs(x)-.59)**2+(y+.615)**2)/.053)*front)
        # Paired, upturned arcs. x and y share the same physical scale.
        cusp = -.397-.060*np.sin(np.clip(abs(x)*np.pi/.19,0,np.pi))
        mouth = np.maximum(smooth(.014-abs(cusp-y),.008)*smooth(.193-abs(x),.014),
                           smooth(.010-abs(x),.006)*smooth(.049-abs(y+.36)))
        layer([248,185,170] if black else [72,42,46],mouth*front)
    elif name.startswith('Ear'):
        inside = smooth(.143-abs(u-.5)-.095*(v-.46)**2-.26*np.maximum(0,v-.68),.012)*smooth(v-.22)*smooth(.775-v,.04)
        layer([158,87,91],inside)
        layer([255,175,167],inside*(.86-.34*v+.16*np.cos((u-.5)*13)))
    elif name=='Nose' or 'Pad' in name or 'Palm' in name:
        col[:] = [166,99,115] if black else [226,124,132]
        layer([255,194,192],.67*np.exp(-((u-.41)**2+(v-.53)**2)/.087))
    elif name.startswith('Whisker'):
        col[:] = [220,200,192] if black else WHITE
    elif 'Paw' in name:
        if not black:
            col[:] = WHITE
        else:
            layer(ink,.42)
    elif name=='Torso':
        dorsal = np.sin(u*np.pi*2)
        if not cuts:
            layer(ink if black else WHITE,smooth(-dorsal-.64,.24)*(.38 if black else .96))
        if striped:
            layer(ink,.87*smooth(dorsal-.978,.013))
            for i in range(4):
                layer(ink,.57*smooth(.031-abs(v-.22-.164*i+.067*dorsal),.014)*smooth(dorsal-.05-.16*(i%2),.16))
    elif name=='Neck':
        if not cuts:
            layer(ink if black else WHITE,smooth(-np.sin(2*np.pi*u)-.15,.15)*(.45 if black else 1))
    elif name=='Tail':
        if striped:
            bands = smooth(np.cos(v*10*np.pi)-.34,.16)
            layer(ink,.76*bands)
            layer(WHITE if kind=='orange' else ink,smooth(v-.875,.025))
    else:
        if name.startswith('Front.') and not cuts:
            # Wrap the bib around the upper arms and softly fade into the wrists.
            inner = np.cos(2*np.pi*u)*(1 if name.endswith('L') else -1)
            layer(ink if black else WHITE,smooth(.47-v-.122*(1-inner),.16)*(.37 if black else 1))
        if striped:
            for t in [.51,.645]:
                layer(ink,.72*smooth(.033-abs(v-t-.015*np.sin(u*2*np.pi)),.012))
            layer(WHITE,smooth(v-.766-.025*np.sin(2*np.pi*u),.02))
    if name=='Neck':
        col *= (1-.14*smooth(v-.41,.46))[...,None]
    if name=='Torso':
        col *= (1-.10*smooth(v-.77,.16)*smooth(-np.sin(u*2*np.pi)-.30,.32))[...,None]
    return np.uint8(np.clip(col,0,255))


def bake(kind,fields,path):
    image = Image.new('RGB',(512*SS,512*SS),tuple(WHITE))
    cuts = cutoffs(fields) if kind=='calico' else None
    layout = {}
    for name,_,_,_,uv in fields:
        coords,u,v = tile(name,uv)
        layout[name] = coords
        x,y,_,_ = TILES[name]
        image.paste(Image.fromarray(paint(kind,name,u,v,cuts)),(x*SS,y*SS))
    image.resize((512,512),Image.Resampling.LANCZOS).save(path,quality=87,method=6)
    return layout
