"""Rebuild a standing kitten from the last approved face and iris textures."""
from pathlib import Path
import argparse
import json
import subprocess
import numpy as np
import face
import coat
import master

HERE = Path(__file__).resolve().parent
SOURCE = '685a8ea6e214b858345e0a66c3b558d26fc02343'
FUR = 'Watercolor fur · runtime atlas'
DETAIL = 'Sepia facial detail'


def inputs(work):
    original = work/'source'
    original.mkdir(exist_ok=True)
    for kind in master.KINDS:
        name = kind+'-cat.glb'
        ref = SOURCE+':games/healing-game/assets/cats/'+name
        (original/name).write_bytes(subprocess.check_output(['git','show',ref],cwd=HERE))
    subprocess.run(['node',HERE/'unpack.cjs',original,work/'base'],check=True)


def make(kind,work,stage):
    path = work/'base'/(kind+'-cat.glb')
    old, binary = face.parse_glb(path.read_bytes())
    materials = {m['name']:m for m in old['materials']}
    eye = old['bufferViews'][old['images'][2]['bufferView']]
    iris = work/(kind+'-iris.jpg')
    start = eye.get('byteOffset',0)
    iris.write_bytes(binary[start:start+eye['byteLength']])
    rig = master.bind(kind)
    shift = np.array(rig['Head'])-master.SEAT_HEAD
    bias = np.array(master.bind('calico')['Head'])-master.SEAT_HEAD
    charts = master.charts(kind)
    cloth, head_uv, relaxed = coat.bake(kind,path,charts)
    atlas = work/(kind+'-fur.jpg')
    atlas.write_bytes(cloth)
    parts = {}
    for name,(seat,tri,n,uv) in face.read(path).items():
        tex = str(atlas) if name==FUR else str(iris) if name.startswith('Cat eyes') else None
        tint = materials[name]['pbrMetallicRoughness'].get('baseColorFactor',[1,1,1])[:3]
        colours = np.tile(tint,(len(seat),1)) if name==DETAIL else None
        parts[name] = dict(name=name,xyz=seat+shift,base=seat+bias,seat=seat,faces=tri,
            uv=head_uv(uv) if name==FUR else uv,colors=colours,
            color=[1,1,1] if name==DETAIL else tint,weights=[{'Head':1.}]*len(seat),
            normal=n,seatNormal=n,image=tex,charts={})

    def append(part,xyz,seat,base,faces,w,uv=None,tint=None,chart=""):
        first = len(part['xyz'])
        arrays = dict(xyz=xyz,base=base,seat=seat,faces=faces+first,
                      normal=master.blend_contacts(chart,xyz,master.normals(xyz,faces),False),
                      seatNormal=master.blend_contacts(chart,seat,master.normals(seat,faces),True))
        if tint is not None:
            arrays['colors'] = np.tile(tint,(len(xyz),1))
        if uv is not None:
            arrays['uv'] = uv
        for key,values in arrays.items():
            part[key] = np.vstack([part[key],values])
        part['weights'].extend(w)

    fur = parts[FUR]
    for (name,xyz,seat,faces,uv),base,relax in zip(charts,master.charts('calico'),relaxed):
        ring = int(np.sum(uv[:,1]==uv[1,1]))
        fur['charts'][name] = [len(fur['xyz']),len(xyz),ring]
        if stage>=3:
            from weights import diffuse
            w = diffuse(name,xyz,faces,uv,ring)
        else:
            w = [{} for _ in xyz]
        append(fur,xyz,seat,base[1],faces,w,uv=relax,chart=name)
    for name,xyz,seat,faces,tint in master.details(kind):
        append(parts[DETAIL],xyz,seat,xyz,faces,[{name:1.}]*len(xyz),tint=tint)
    meshes = list(parts.values())
    count = sum(len(m['faces']) for m in meshes)
    assert count<=5500,count
    stride,duration,frames = 0,1.6,[]
    if stage>=4:
        import gait
        stride,duration,frames = gait.frames(rig,kind)
    obj = dict(kind=kind,bind=rig,parts=meshes,frames=frames,duration=duration,stride=stride)
    (work/(kind+'.json')).write_text(json.dumps(obj,default=lambda x:x.tolist(),separators=(',',':')))
    print(kind,count,'triangles,',len(rig),'bones,',len(cloth),'bytes of coat texture')
    if stage>=4:
        import export, metrics
        raw = work/(kind+'-raw.glb')
        export.write(obj,raw,materials)
        subprocess.run(['node',HERE.parent/'cat-walk/compress.mjs',raw,work/(kind+'-cat.glb')],
                       stdout=subprocess.DEVNULL,check=True)
        metrics.record(obj,work/(kind+"-cat.glb"))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work', type=Path)
    parser.add_argument('--kind', choices=master.KINDS)
    parser.add_argument('--stage',type=int,choices=[2,3,4,5],default=5)
    parser.add_argument('--blender', action='store_true')
    options=parser.parse_args()
    work = options.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    inputs(work)
    for kind in ([options.kind] if options.kind else master.KINDS):
        make(kind,work,options.stage)
        if options.blender:
            extra = {2:['--mesh-only'],3:['--rig']}.get(options.stage,[])
            subprocess.run(['blender','-b','-t','3','--python-exit-code','1','--python',
                            HERE/'blender.py','--',work/(kind+'.json'),work,*extra],check=True)
