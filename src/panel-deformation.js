import { panelSpecs } from './panels.js';
import { skinWeights } from './softbody.js';

const {center,half}=panelSpecs.hood;
const back=skinWeights(0,center[1],center[2]-half[2]);
const front=skinWeights(0,center[1],center[2]+half[2]);
export function hoodCompression(offset) {
  let rear=0,nose=0;
  for(const [node,weight] of back) rear+=offset[node+2]*weight;
  for(const [node,weight] of front) nose+=offset[node+2]*weight;
  return Math.max(0,Math.min(.6,rear-nose-.08));
}

// A single broad crease at the hood's middle, driven by local longitudinal
// compression. Both rendering and detached hull construction call this with
// the same undeformed chassis-space position and interpolated displacement.
// This is deliberately a low-cost geometric approximation, not a metal solver.
export function hoodFold(z, compression) {
  const along=Math.max(0,1-Math.abs((z-center[2])/half[2]));
  return along*compression*.55;
}

const rear = panelSpecs.tail;
const rearDeckEdge = rear.center[2] - rear.half[2];
const rearDeckHinge = rear.center[2] + rear.half[2];
const rearEdgeWeights = skinWeights(0, rear.center[1], rearDeckEdge);
const rearHingeWeights = skinWeights(0, rear.center[1], rearDeckHinge);

export function rearDeckCompression(offset) {
  let edge = 0, hinge = 0;
  for (const [node, weight] of rearEdgeWeights) edge += offset[node + 2] * weight;
  for (const [node, weight] of rearHingeWeights) hinge += offset[node + 2] * weight;
  return Math.max(0, Math.min(0.45, edge - hinge - 0.04));
}

// Lift the rear deck between its hinge and bumper edge. The hinge, lamps,
// diffuser and bumper stay with their base cage deformation.
export function rearDeckFold(y, z, compression) {
  const along = Math.max(0, 1 - Math.abs(z - rear.center[2]) / rear.half[2]);
  const height = Math.max(0, Math.min(1, (y - rear.center[1] - 0.06) / 0.12));
  return along * height * compression * 0.8;
}

const archAnchors = [0, 1, 2, 3].map(index => {
  const [x, y, z] = panelSpecs["wheel" + index].center;
  const side = Math.sign(x);
  const end = Math.sign(z);
  return {
    side, end,
    outer: skinWeights(x, y, z),
    opposite: skinWeights(-x, y, z),
    nearSill: skinWeights(x, y, z * 0.3),
    farSill: skinWeights(-x, y, z * 0.3),
    bumper: skinWeights(x, y, z + end * 0.64),
  };
});

function displacementAt(weights, offset, axis) {
  let result = 0;
  for (const [node, weight] of weights) result += offset[node + axis] * weight;
  return result;
}

export function fenderLoads(offset) {
  return archAnchors.map(({side, end, outer, opposite, nearSill, farSill, bumper}) => {
    const near = displacementAt(outer, offset, 0);
    const far = displacementAt(opposite, offset, 0);
    const widthLoss = Math.max(0, side * (far - near));
    const endCrush = end * (displacementAt(outer, offset, 2) - displacementAt(bumper, offset, 2));
    // A shared width loss can push both arches outward. Weight it by the
    // local movement so the struck side rolls more than the far side.
    const nearMotion = Math.abs(near - displacementAt(nearSill, offset, 0));
    const farMotion = Math.abs(far - displacementAt(farSill, offset, 0));
    const localShare = nearMotion / Math.max(0.001, nearMotion + farMotion);
    return Math.min(0.12, Math.max(0, Math.max(widthLoss * localShare, endCrush) - 0.055) * 0.42);
  });
}

// Roll the lip outward near the upper arch. Taper to zero across the panel
// boundaries so adjoining pieces receive the same displacement at a seam.
export function fenderFlare(x, y, z, loads) {
  const index = fenderIndex(x, z);
  const load = loads[index];
  if (!load || Math.abs(x) < 0.78 || y < 0.43 || y > 1.03) return 0;
  const [, , axle] = panelSpecs["wheel" + index].center;
  const length = Math.max(0, 1 - Math.abs(z - axle) / 0.56);
  const height = Math.max(0, 1 - Math.abs(y - 0.73) / 0.30);
  return Math.sign(x) * load * length * height * Math.min(1, (Math.abs(x) - 0.78) / 0.18);
}

export function fenderIndex(x, z) {
  return (z >= 0 ? 2 : 0) + (x > 0 ? 1 : 0);
}

// The intact slick sweeps a radius below .373 m about its hub. Leave a
// small margin for chords across the low-poly wheel well. Limit motion
// relative to the displaced mount, so the whole opening can still shift.
const hubs = Array.from({length:4}, (_,i)=>panelSpecs["wheel"+i].center);
const hubWeights = hubs.map(center=>skinWeights(...center));
export function wheelMounts(frame) {
  return hubWeights.map(w=>[displacementAt(w,frame,0),0,displacementAt(w,frame,2)]);
}

export function wheelTravel(x,y,z) {
  const [a,b,c]=hubs[fenderIndex(x,z)];
  const distance = Math.hypot(x-a,y-b,z-c);
  // Fade protection outside the opening instead of pinning the whole fender.
  return distance > 1.05 ? -1 : Math.max(0,distance-.465) + 3*Math.max(0,distance-.7);
}

export function clearWheel(pos,k,center,index,travel,mounts,x,y,z) {
  const mount=mounts[index];
  const dx=pos[k]+center[0]-x-mount[0],dy=pos[k+1]+center[1]-y,dz=pos[k+2]+center[2]-z-mount[2];
  const d2=dx*dx+dy*dy+dz*dz;
  if(d2<=travel*travel)return;
  const [a,b,c]=hubs[index];
  if(dx*(x-a)+dy*(y-b)+dz*(z-c)>=0)return;
  const scale=travel/Math.sqrt(d2);
  pos[k]=x-center[0]+mount[0]+dx*scale;
  pos[k+1]=y-center[1]+dy*scale;
  pos[k+2]=z-center[2]+mount[2]+dz*scale;
}
