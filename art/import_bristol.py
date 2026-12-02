"""Extract track-aligned elevation sections and barrier faces from the supplied Bristol GLB.
Run with Python and NumPy. The glTF's two opposite basis rotations cancel at mesh level.
"""
import json, math, struct, sys
from pathlib import Path
import numpy as np

source = Path(sys.argv[1])
data = source.read_bytes()
size = struct.unpack_from("<I", data, 12)[0]
g = json.loads(data[20:20+size])
binary = memoryview(data)[28+size:]
def values(i):
    a = g["accessors"][i]
    b = g["bufferViews"][a["bufferView"]]
    t = {5123:"<u2",5125:"<u4",5126:"<f4"}[a["componentType"]]
    cols = {"SCALAR":1,"VEC3":3}[a["type"]]
    stride=b.get("byteStride",np.dtype(t).itemsize*cols)
    return np.ndarray((a["count"],cols),dtype=t,buffer=binary,offset=b.get("byteOffset",0)+a.get("byteOffset",0),strides=(stride,np.dtype(t).itemsize))
def edges(names):
    pieces=[]
    for parent in g["nodes"][2::2]:
        if not names(parent["name"]): continue
        m=g["meshes"][g["nodes"][parent["children"][0]]["mesh"]]
        for prim in m["primitives"]:
            tri=values(prim["attributes"]["POSITION"])[values(prim["indices"]).reshape(-1,3)]
            pieces.extend([np.stack((tri[:,i],tri[:,(i+1)%3]),axis=1) for i in range(3)])
    return np.unique(np.concatenate(pieces).round(4),axis=0)
road=edges(lambda n:"TARMAC" in n)
apron=edges(lambda n:"APRON" in n or "PITLANE" in n or n=="infieldRoad1")
walls=edges(lambda n:n=="OuterWalls")
inside=edges(lambda n:"WALL" in n)
def cut(e,origin,axis):
    # Find edge crossings of the vertical plane extending laterally from the centerline.
    a,b=e[:,0],e[:,1]
    fa=(a[:,0]-origin[0])*axis[1]-(a[:,2]-origin[1])*axis[0]
    fb=(b[:,0]-origin[0])*axis[1]-(b[:,2]-origin[1])*axis[0]
    keep=(fa*fb<=0)&(abs(fa-fb)>1e-7)
    u=fa[keep]/(fa[keep]-fb[keep])
    pts=a[keep]+(b[keep]-a[keep])*u[:,None]
    d=(pts[:,0]-origin[0])*axis[0]+(pts[:,2]-origin[1])*axis[1]
    return d,pts[:,1]
N=440
center=np.array([2.,3.]); outer=[]
finish=edges(lambda n:n=="linefinish0")[:,:, [0,2]].reshape(-1,2)
mean=finish.mean(axis=0)
_,_,basis=np.linalg.svd(finish-mean,full_matrices=False)
normal=np.array([-basis[0,1],basis[0,0]])
start=math.atan2(-40-center[1],72-center[0])
# Intersect the timing stripe with the measured middle groove.
for _ in range(4):
    ray=np.array([math.cos(start),math.sin(start)])
    d,_=cut(road,center,ray); d=d[d>0]; radius=(d.min()+d.max())*.5
    error=np.dot(center+radius*ray-mean,normal)
    start-=error/(radius*np.dot(np.array([-ray[1],ray[0]]),normal))
for i in range(N):
    a=start-2*math.pi*i/N
    ray=np.array([math.cos(a),math.sin(a)])
    d,_=cut(road,center,ray);d=d[d>0]
    outer.append(center+(d.min()+d.max())*.5*ray)
outer=np.array(outer)
for _ in range(3):outer=(np.roll(outer,1,axis=0)+2*outer+np.roll(outer,-1,axis=0))*.25
lengths=np.linalg.norm(np.roll(outer,-1,axis=0)-outer,axis=1)
dist=np.r_[0,np.cumsum(lengths)]
at=np.arange(N)*dist[-1]/N
loop=np.vstack([outer,outer[0]])
path=np.array([np.interp(at,dist,loop[:,k]) for k in range(2)]).T
rows=[]
for i,p in enumerate(path):
    tang=path[(i+1)%N]-path[i-1];tang/=np.linalg.norm(tang);side=np.array([-tang[1],tang[0]])
    d,h=cut(road,p,side);mask=abs(d)<32;d,h=d[mask],h[mask]
    e,y=cut(apron,p,side);mask=(e<d.min()+.03)&(e>-46);e,y=e[mask],y[mask]
    lateral=np.r_[e,d];elev=np.r_[y,h];order=np.argsort(lateral)
    height=np.interp(np.arange(-36,17),lateral[order],elev[order])
    wo,_=cut(walls,p,side);wi,_=cut(inside,p,side)
    candidates=wi[(wi<0)&(wi>-45)]
    rows.append([*p,min(wo[wo>0]),max(candidates) if candidates.size else -38,*height])
# At pit openings the nearest wall can jump between two separate physical barriers.
# Retain those barrier faces as separate segments, including both sides of the pit boxes.
segments=set()
for parent in g["nodes"][2::2]:
    if "WALL" not in parent["name"]:continue
    mesh=g["meshes"][g["nodes"][parent["children"][0]]["mesh"]]
    for prim in mesh["primitives"]:
        tri=values(prim["attributes"]["POSITION"])[values(prim["indices"]).reshape(-1,3)]
        for face in tri:
            hits=[]
            for a,b in zip(face,np.roll(face,-1,axis=0)):
                if (a[1]<-.85)!=(b[1]<-.85):
                    p=a+(b-a)*((-.85-a[1])/(b[1]-a[1]))
                    hits.append(tuple(round(float(p[k]),3) for k in (0,2)))
            if len(hits)==2 and math.dist(*hits)>.035:
                segments.add(tuple(sorted(hits)))
Path("src/bristol-pit-walls.json").write_text(json.dumps(sorted(segments),separators=(",",":"))+"\n")
dest=Path("src/bristol-sections.json");dest.write_text(json.dumps(np.array(rows).round(3).tolist(),separators=(",",":"))+"\n")
print("Measured racing centerline",round(dist[-1],2),"m; outer / inner barrier offset ranges",np.min(rows,axis=0)[2:4],np.max(rows,axis=0)[2:4])
