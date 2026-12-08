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
