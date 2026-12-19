"""Generate all four coats from one topology, a neutral build and three shape keys."""
from pathlib import Path
import argparse
import json
import subprocess
import numpy as np

import coat
import export
import face
import gait
import master
import metrics
from weights import diffuse

HERE = Path(__file__).resolve().parent
FUR = 'Watercolor fur · runtime atlas'
EYES = 'Cat eyes · runtime'


def make(kind,work,basis):
    rig = master.bind(kind)
    charts = master.charts(kind)
    anatomy_count = len(charts)
    charts.extend(master.details(kind))
    charts.extend(face.shapes(kind))
    atlas = work/(kind+'-fur.webp')
    mapped = coat.bake(kind,charts,atlas)
    meshes = []
    for part in [FUR,EYES]:
        pieces,weights,anatomy,features = [],[],{},{}
        for index,((name,xyz,seat,tri,uv),ref) in enumerate(zip(charts,basis,strict=True)):
            assert name==ref[0] and np.array_equal(tri,ref[3]) and np.array_equal(uv,ref[4])
            if name.startswith('Eye.') != (part==EYES):
                continue
            start = len(weights)
            if index < anatomy_count:
                ring = int(np.sum(uv[:,1]==uv[1,1]))
                anatomy[name] = [start,len(xyz),ring]
                weights.extend(diffuse(name,xyz,tri,uv,ring))
            else:
                joint = name.split('.')[0]+'.'+name.split('.')[1][0] if 'Paw' in name else 'Head'
                weights.extend([{joint:1.}]*len(xyz))
                if 'Paw' not in name:
                    features[name] = [start,len(xyz)]
            def shading(p,seated):
                return master.blend_contacts(name,p,master.normals(p,tri),seated)
            pieces.append(dict(xyz=xyz,seat=seat,base=ref[1],faces=tri+start,
                              uv=mapped[name],normal=shading(xyz,False),seatNormal=shading(seat,True)))
        arrays = {k:np.vstack([p[k] for p in pieces]) for k in pieces[0]}
        meshes.append(dict(name=part,**arrays,colors=None,color=[1,1,1],weights=weights,
                           image=str(atlas),charts=anatomy,features=features))
    count = sum(len(m['faces']) for m in meshes)
    assert 2400<=count<=3000,count
    stride,duration,frames = gait.frames(rig,kind)
    obj = dict(kind=kind,bind=rig,parts=meshes,frames=frames,duration=duration,stride=stride)
    (work/(kind+'.json')).write_text(json.dumps(obj,default=lambda x:x.tolist(),separators=(',',':')))
    raw,out = work/(kind+'-raw.glb'),work/(kind+'-cat.glb')
    export.write(obj,raw)
    subprocess.run(['node',HERE.parent/'cat-walk/compress.mjs',raw,out],stdout=subprocess.DEVNULL,check=True)
    metrics.record(obj,out)
    print(kind,count,'triangles,',len(rig),'bones,',atlas.stat().st_size,'bytes WebP,',out.stat().st_size,'bytes GLB')
    return out.stat().st_size


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work',type=Path)
    parser.add_argument('--blender',action='store_true')
    options = parser.parse_args()
    work = options.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    neutral = [*master.charts('calico'),*master.details('calico'),*face.shapes('calico')]
    total = sum(make(kind,work,neutral) for kind in master.KINDS)
    print('Four animated, textured GLBs:',total,'bytes',flush=True)
    assert total<=350000
    if options.blender:
        for kind in master.KINDS:
            subprocess.run(['blender','-b','-t','3','--python-exit-code','1','--python',
                            HERE/'blender.py','--',work/(kind+'.json'),work],check=True)
