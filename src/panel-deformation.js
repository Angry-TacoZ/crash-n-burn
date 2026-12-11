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
