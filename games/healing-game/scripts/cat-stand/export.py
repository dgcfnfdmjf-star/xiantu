"""Standalone glTF 2.0 writer for the standing bind, Seat key and Walk."""
from copy import deepcopy
from pathlib import Path
import json
import struct
import numpy as np
from master import SEAT_HEAD


def write(model, path, source):
    nodes, meshes, materials = [],[],[]
    accessors, views, images, textures = [],[],[],[]
    data = bytearray()
    def view(payload, target=None):
        data.extend(bytes(-len(data)%4))
        item = dict(buffer=0,byteOffset=len(data),byteLength=len(payload))
        if target:
            item['target'] = target
        views.append(item)
        data.extend(payload)
        return len(views)-1

    def add(values, dtype='f', target=None, normalized=False, bounds=False):
        a = np.ascontiguousarray(values,dtype='<'+dtype)
        width = a.shape[1] if a.ndim==2 else 1
        assert np.isfinite(a).all()
        desc = dict(bufferView=view(a.tobytes(),target),count=len(a),
                    type={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[width],
                    componentType={'f':5126,'B':5121,'H':5123}[dtype])
        if normalized:
            desc['normalized'] = True
        if bounds:
            desc.update(min=np.atleast_1d(a.min(axis=0)).tolist(),max=np.atleast_1d(a.max(axis=0)).tolist())
        accessors.append(desc)
        return len(accessors)-1

    def pack(a,grid):
        return np.rint(a*grid)/grid

    def skinned(weights):
        joint = np.zeros((len(weights),4),'B')
        weight = np.zeros_like(joint)
        for i,row in enumerate(weights):
            indices = [names.index(k) for k in row]
            values = np.asarray(list(row.values()))*255
            base = np.floor(values).astype(int)
            # Largest remainder prevents a quantized sum of 254 or 256.
            base[np.argsort(base-values)[:255-base.sum()]] += 1
            joint[i,:len(row)] = indices
            weight[i,:len(row)] = base
        return dict(JOINTS_0=add(joint,'B',34962),WEIGHTS_0=add(weight,'B',34962,True))

    names = list(model['bind'])
    for bone, point in model['bind'].items():
        nodes.append(dict(name=bone,translation=point))
    nodes[0]['children'] = list(range(1,len(names)))
    head = nodes[names.index('Head')]
    head.update(children=[], extras=dict(stand=head['translation'],seat=SEAT_HEAD.tolist()))
    inverse = np.tile(np.eye(4),(len(names),1,1))
    inverse[:,3,:3] = -np.asarray(list(model['bind'].values()))
    skin = dict(skeleton=0, joints=list(range(len(names))),inverseBindMatrices=add(inverse.reshape(-1,16)))
    roots = [0]
    for part in model['parts']:
        name = part['name']
        dynamic = name.startswith(('Watercolor','Sepia'))
        pos = pack(part['xyz'] if dynamic else part['seat']-SEAT_HEAD,65536)
        norm = pack(part['normal'],2048)
        attrs = dict(POSITION=add(pos,target=34962,bounds=True),NORMAL=add(norm,target=34962))
        primitive = dict(material=len(materials),attributes=attrs,indices=add(part['faces'].ravel(),'H',34963))
        mesh = dict(name=name,primitives=[primitive])
        node = dict(name=name,mesh=len(meshes))
        material = deepcopy(source[name])
        pbr = material['pbrMetallicRoughness']
        if dynamic:
            attrs.update(skinned(part['weights']))
            primitive['targets'] = [dict(
                POSITION=add(pack(part['seat'],65536)-pos,target=34962,bounds=True),
                NORMAL=add(pack(part['seatNormal'],2048)-norm,target=34962))]
            mesh.update(weights=[0],extras=dict(targetNames=['Seat']))
            node['skin'] = 0
            if part['charts']:
                node.update(name=model['kind'].capitalize()+'Cat_Fur',extras=dict(charts=part['charts']))
            roots.append(len(nodes))
        else:
            head['children'].append(len(nodes))
        if part['image']:
            uv = np.rint(part['uv']*65535).clip(0,65535)
            attrs['TEXCOORD_0'] = add(uv,'H',34962,True)
            texture = dict(index=len(textures))
            pbr['baseColorTexture'] = texture
            if 'emissiveTexture' in material:
                material['emissiveTexture'] = texture
            textures.append(dict(source=len(images)))
            images.append(dict(mimeType='image/jpeg',bufferView=view(Path(part['image']).read_bytes())))
        if part['colors'] is not None:
            pbr['baseColorFactor'] = [1]*4
            rgba = np.column_stack([part['colors'],np.ones(len(pos))])
            attrs['COLOR_0'] = add(np.rint(rgba*255),'B',34962,True)
        materials.append(material)
        nodes.append(node)
        meshes.append(mesh)

    frames = model['frames']
    times = add(np.linspace(0,model['duration'],len(frames)),bounds=True)
    animation = dict(name='Walk',samplers=[],channels=[])
    for j,name in enumerate(names):
        for i,key in enumerate(['translation','rotation']):
            values = np.array([f[name][i] for f in frames])
            if np.all(values==values[0]):
                continue
            animation['channels'].append(dict(sampler=len(animation['samplers']),target=dict(node=j,path=key)))
            animation['samplers'].append(dict(input=times,output=add(values)))
    nodes.append(dict(name='CatWalkRig',children=roots,extras=dict(standPose=True,
        catWalkRadius=.71,catWalkStride=model['stride'],catWalkDuration=model['duration'],
        catWalkForward='+Z',catWalkStanceFraction=.60)))
    data.extend(bytes(-len(data)%4))
    doc = dict(asset=dict(version='2.0',generator='Healing Garden standing kitten'),
               scenes=[dict(nodes=[len(nodes)-1])],scene=0,nodes=nodes,meshes=meshes,
               skins=[skin],materials=materials,images=images,textures=textures,
               animations=[animation],accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(data))])
    manifest = json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
    manifest += b' '*(-len(manifest)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(manifest)+len(data),len(manifest),b'JSON')
                     +manifest+struct.pack('<I4s',len(data),b'BIN\0')+data)
