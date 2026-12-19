"""Standalone glTF 2.0 writer for the standing bind, Seat key and Walk."""
from pathlib import Path
import json
import struct
import numpy as np
from master import SEAT_HEAD


def write(model, path):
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
        # glTF requires four-byte alignment for each normal in a vertex stream.
        payload = np.pad(a,((0,0),(0,1))) if dtype=='b' else a
        desc = dict(bufferView=view(payload.tobytes(),target),count=len(a),
                    type={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[width],
                    componentType={'f':5126,'B':5121,'b':5120,'H':5123}[dtype])
        if dtype=='b':
            views[-1]['byteStride'] = 4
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
        dynamic = bool(part['charts'])
        pos = pack(part['xyz'] if dynamic else part['seat']-SEAT_HEAD,16384)
        norm = np.rint(part['normal']*127)
        attrs = dict(POSITION=add(pos,target=34962,bounds=True),NORMAL=add(norm,'b',34962,True))
        primitive = dict(material=len(materials),attributes=attrs,indices=add(part['faces'].ravel(),'H',34963))
        mesh = dict(name=name,primitives=[primitive])
        node = dict(name=name,mesh=len(meshes))
        material = dict(name=name,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.95))
        if not dynamic:
            material.update(emissiveTexture=dict(index=0),emissiveFactor=[.72]*3)
            material['pbrMetallicRoughness']['baseColorFactor'] = [.28,.28,.28,1]
        node['extras'] = dict(features=part['features'])
        pbr = material['pbrMetallicRoughness']
        if dynamic:
            attrs.update(skinned(part['weights']))
            primitive['targets'] = [dict(
                POSITION=add(pack(part['seat'],16384)-pos,target=34962,bounds=True),
                NORMAL=add(pack(part['seatNormal']-norm/127,512),target=34962))]
            mesh.update(weights=[0],extras=dict(targetNames=['Seat']))
            node['skin'] = 0
            if part['charts']:
                node['name'] = model['kind'].capitalize()+'Cat_Fur'
                node['extras']['charts'] = part['charts']
            roots.append(len(nodes))
        else:
            head['children'].append(len(nodes))
        uv = np.rint(part['uv']*4096)*16
        attrs['TEXCOORD_0'] = add(uv,'H',34962,True)
        pbr['baseColorTexture'] = dict(index=0)
        if not images:
            textures.append(dict(extensions={'EXT_texture_webp':dict(source=0)}))
            images.append(dict(mimeType='image/webp',bufferView=view(Path(part['image']).read_bytes())))
        materials.append(material)
        nodes.append(node)
        meshes.append(mesh)

    frames = model['frames']
    times = add(np.linspace(0,model['duration'],len(frames)),bounds=True)
    animation = dict(name='Walk',samplers=[],channels=[])
    # Pack like-sized channels together. Identical joint curves (such as
    # pelvis and chest pitch) can safely read the very same sampler.
    for i,key in enumerate(['translation','rotation']):
        curves,lookup = [],{}
        for j,name in enumerate(names):
            values = np.array([f[name][i] for f in frames],dtype='<f')
            if np.all(values==values[0]):
                continue
            which = values.tobytes()
            if which not in lookup:
                lookup[which] = len(animation['samplers'])
                curves.append(values)
                animation['samplers'].append(dict(input=times,output=len(accessors)))
                accessors.append(dict(bufferView=len(views),byteOffset=(len(curves)-1)*values.nbytes,
                                      componentType=5126,type='VEC'+str(3+i),count=len(frames)))
            animation['channels'].append(dict(sampler=lookup[which],target=dict(node=j,path=key)))
        view(np.vstack(curves).tobytes())
    nodes.append(dict(name='CatWalkRig',children=roots,extras=dict(standPose=True,
        catWalkRadius=.71,catWalkStride=model['stride'],catWalkDuration=model['duration'],
        catWalkForward='+Z',catWalkStanceFraction=.60)))
    data.extend(bytes(-len(data)%4))
    doc = dict(asset=dict(version='2.0',generator='Healing Garden kitten B'),
               extensionsUsed=['EXT_texture_webp','KHR_mesh_quantization'],
               extensionsRequired=['EXT_texture_webp','KHR_mesh_quantization'],
               scenes=[dict(nodes=[len(nodes)-1])],scene=0,nodes=nodes,meshes=meshes,
               skins=[skin],materials=materials,images=images,textures=textures,
               animations=[animation],accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(data))])
    manifest = json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
    manifest += b' '*(-len(manifest)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(manifest)+len(data),len(manifest),b'JSON')
                     +manifest+struct.pack('<I4s',len(data),b'BIN\0')+data)
