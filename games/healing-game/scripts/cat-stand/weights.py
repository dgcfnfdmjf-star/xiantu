"""Heat diffusion on the welded standing mesh, with hinge/pad constraints."""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve


def landmarks(name):
    # Painted ring constraints. Fractional mixed seeds form a smooth, broad
    # shoulder instead of assigning the entire cap to a single moving limb.
    side = name[-2:]
    if name=='Torso':
        return [(0,'Pelvis'), (4,'Pelvis'), (6,'Body'), (7,'Spine'), (9,'Chest'), (13,'Chest')]
    if name=='Neck':
        return [(0,'Chest'),(1,'Chest'),(2,'Neck'),(4,'Head'),(6,'Head')]
    if name=='Tail':
        # Fractions .11 to .28, .5, .75 and 1 of the thirteen tail rows.
        return [(0,'Pelvis'),(2,'TailRoot'),(3,'TailRoot'),(6,'TailMid'),(9,'TailTip'),(12,'TailTip')]
    # Percentages painted along longitudinal rows. Spread the transfer
    # over several rings so a planted paw can turn independently of the
    # shoulder without pulling the entire change into one strip of UVs.
    if name.startswith('Front'):
        bones = ['Chest', 'FrontUpper'+side, 'FrontLower'+side, 'FrontPaw'+side]
        rows = [
            (100, 0, 0, 0), (81,19, 0, 0), (57,43, 0, 0),
            ( 36,64, 0, 0), (20,79, 1, 0), ( 8,91, 1, 0),
            (  0,98, 2, 0), ( 0,83,16, 1), ( 0,54,42, 4),
            (  0,26,68, 6), ( 0, 8,74,18), ( 0, 0,66,34),
            (  0, 0,44,56), ( 0, 0,18,82), ( 0, 0, 0,100)]
    else:
        bones = ['Pelvis', 'Haunch'+side, 'RearUpper'+side,
                 'RearLower'+side, 'RearAnkle'+side, 'RearPaw'+side]
        rows = [
            (100, 0, 0, 0, 0, 0), (75, 5,20, 0, 0, 0), (51, 9,40, 0, 0, 0),
            ( 28,17,50, 5, 0, 0), (14,31,45,10, 0, 0), ( 5,39,39,17, 0, 0),
            (  2,28,40,30, 0, 0), ( 0, 7,46,47, 0, 0), ( 0, 0,36,61, 3, 0),
            (  0, 0,23,71, 6, 0), ( 0, 0, 8,82,10, 0), ( 0, 0, 0,79,15, 6),
            (  0, 0, 0,55,25,20), ( 0, 0, 0,21,49,30), ( 0, 0, 0, 0,64,36),
            (  0, 0, 0, 0,55,45), ( 0, 0, 0, 0,24,76), ( 0, 0, 0, 0, 0,100)]
    assert all(sum(row)==100 for row in rows)
    return [(i,bone,percent/100) for i,row in enumerate(rows)
            for bone,percent in zip(bones,row) if percent]


def diffuse(name, xyz, faces, uv, ring):
    if 'Paw' in name:
        return [{name:1.0} for _ in xyz]
    locks = [(i,b,v[0] if v else 1.) for i,b,*v in landmarks(name)]
    names = sorted(set(b for _,b,_ in locks))
    # One node per spatial vertex, including both sides of the UV cut.
    points, first, idx = np.unique(xyz,axis=0,return_index=True,return_inverse=True)
    idx = idx.ravel()
    level = np.rint(uv[first,1]*locks[-1][0]).astype(int)
    seeds = np.zeros((len(points),len(names)))
    for i,b,value in locks:
        seeds[level==i,names.index(b)] = value
    a,b,c = idx[faces].T
    edges = np.unique(np.sort(np.stack([np.r_[a,b,c],np.r_[b,c,a]],1),axis=1),axis=0)
    a,b = edges.T
    # An implicit diffusion step with heat sources on each painted ring.
    # Inverse edge length reduces propagation across long, thin triangles.
    conductance = 1/np.linalg.norm(points[a]-points[b],axis=1).clip(.014,.080)
    graph = coo_matrix((conductance,(a,b)),shape=(len(points),)*2).tocsr()
    graph = graph+graph.T
    source = 260*seeds.sum(axis=1)
    heat = spsolve(diags(graph.sum(axis=1).A1+source)-graph, seeds*source[:,None])
    # Smooth the transfers around each cylindrical hinge. Keep the joint
    # collar rigidly attached, even on the outside of a very tight turn.
    for j in np.unique(level):
        mask = level==j
        heat[mask] = .35*heat[mask]+.65*heat[mask].mean(axis=0)
    heat[level==0] = seeds[level==0]
    heat[level==locks[-1][0]] = seeds[level==locks[-1][0]]
    result = []
    for row in heat[idx]:
        ind = [i for i in np.argsort(-row)[:4] if row[i]>.004]
        result.append({names[i]:float(row[i]/row[ind].sum()) for i in ind})
    return result
