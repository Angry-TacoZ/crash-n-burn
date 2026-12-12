// A damped, braced cage in chassis space. Anchors and beam lengths yield locally on impact.
// The shell and stronger frame share a lattice, but yield independently.
import { clamp } from "./circuits.js";

const nx = 3,
  ny = 2,
  nz = 5,
  count = nx * ny * nz;
const id = (x, y, z) => x + nx * (y + ny * z);
const base = new Float32Array(count * 3),
  beams = [];
for (let z = 0; z < nz; z++)
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const i = id(x, y, z);
      base.set([(x - 1) * 1.06, 0.14 + y * 1.49, (z - 2) * 1.21], i * 3);
      for (let dz = -1; dz <= 0; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const a = x + dx,
              b = y + dy,
              c = z + dz;
            if (a < 0 || a >= nx || b < 0 || b >= ny || c < 0) continue;
            const j = id(a, b, c);
            if (j < i) beams.push([j * 3, i * 3]);
          }
    }
function length(p, a, b) {
  return Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
}

// Project neighboring cage nodes apart along their original axes. The shell
// can still shear and crush, but cannot pass through itself. These are game
// constraints, not a measurement of a particular vehicle's crash structure.
function separate(p, a, b, axis, minimum, velocity) {
  const gap = p[b + axis] - p[a + axis];
  if (gap >= minimum) return;
  const correction = (minimum - gap) * 0.5;
  p[a + axis] -= correction;
  p[b + axis] += correction;
  if (velocity) {
    velocity[a + axis] = Math.min(0, velocity[a + axis]);
    velocity[b + axis] = Math.max(0, velocity[b + axis]);
  }
}
// The door beam sits inboard of the outer skin. Move its exclusion plane
// with the frame and remove only the inward component of rebound velocity.
function constrain(p, frame, velocity) {
  for (let z = 1; z <= 3; z++)
    for (let y = 0; y < ny; y++)
      for (let side = -1; side <= 1; side += 2) {
        const i = 3 * id(side + 1, y, z);
        const limit = base[i] + frame[i] - side * (y ? .12 : .18);
        if (side * (p[i] - limit) < 0) {
          p[i] = limit;
          if (velocity && side * velocity[i] < 0) velocity[i] = 0;
        }
      }

  for (let pass = 0; pass < 2; pass++)
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const a = 3 * id(x, y, z), cabin = z > 0 && z < 4;
          if (x < 2) separate(p, a, 3 * id(x + 1, y, z), 0, cabin ? 0.45 : 0.22, velocity);
          if (y < 1) separate(p, a, 3 * id(x, y + 1, z), 1, cabin ? 0.85 : 0.35, velocity);
          if (z < 4) separate(p, a, 3 * id(x, y, z + 1), 2, z === 1 || z === 2 ? 0.65 : 0.25, velocity);
        }
}
// Each column of a trilinear cell's Jacobian is a convex combination
// of four parallel edges. By multilinearity, bounding the 4^3 signed
// products bounds the whole cell, including points between the corners.
const cells = [];
for (let z = 0; z < nz - 1; z++)
  for (let x = 0; x < nx - 1; x++) cells.push(3 * id(x, 0, z));
const corners = [0, 3, 9, 12, 18, 21, 27, 30];
const xEdges = [0, 9, 18, 27], yEdges = [0, 3, 18, 21], zEdges = [0, 3, 9, 12];

function stableCell(p, start) {
  for (let i = 0; i < 4; i++) {
    const a = start + xEdges[i];
    const x = p[a+3]-p[a], y = p[a+4]-p[a+1], z = p[a+5]-p[a+2];
    if (x < .18) return false;
    for (let j = 0; j < 4; j++) {
      const b = start + yEdges[j];
      const u = p[b+9]-p[b], v = p[b+10]-p[b+1], w = p[b+11]-p[b+2];
      if (v < .3) return false;
      const ax = y*w-z*v, ay = z*u-x*w, az = x*v-y*u;
      for (let k = 0; k < 4; k++) {
        const c = start + zEdges[k], dz = p[c+20]-p[c+2];
        if (dz < .2 || ax*(p[c+18]-p[c]) + ay*(p[c+19]-p[c+1]) + az*dz < .11)
          return false;
      }
    }
  }
  return true;
}

// Keep each node paired with its supporting frame during permanent crush.
// Moving both toward their previous valid coordinates by the same fraction
// preserves the linear door-to-beam clearance. Recheck shared neighbors.
// After eight passes reject only unstable cells. Each rejection then fixes
// at least one more node permanently to its known-good position.
function preserveVolume(p, reference, velocity, frame, previousFrame) {
  for (let pass = 0; pass <= 8 + cells.length; pass++) {
    let stable = true;
    for (const start of cells) {
      if (stableCell(p, start) && (!frame || stableCell(frame, start))) continue;
      stable = false;
      const blend = pass < 8 ? .35 : 1;
      for (const corner of corners)
        for (let i = start + corner; i < start + corner + 3; i++) {
          p[i] += blend * (reference[i] - p[i]);
          if (frame) frame[i] += blend * (previousFrame[i] - frame[i]);
          if (velocity) velocity[i] *= .5;
        }
    }
    if (stable) return;
  }
  throw new Error("Invalid reference cage");
}

export class Cage {
  constructor({ shellStiffness = 1, frameStiffness = 1, cabinStiffness = 1 } = {}) {
    for (const scale of [shellStiffness, frameStiffness, cabinStiffness])
      if (!Number.isFinite(scale) || scale <= 0) throw new RangeError("Invalid vehicle stiffness");
    this.shellStiffness = shellStiffness;
    this.frameStiffness = frameStiffness;
    this.cabinStiffness = cabinStiffness;
    this.points = base.slice();
    this.rest = base.slice();
    this.previousRest = base.slice();
    this.velocity = new Float32Array(base.length);
    this.forces = new Float32Array(base.length);
    this.offset = new Float32Array(base.length);
    this.frame = base.slice();
    this.frameOffset = new Float32Array(base.length);
    this.frameFatigue = new Float32Array(count);
    this.frameRevision = 0;
    this.lengths = Float32Array.from(beams, ([a, b]) => length(base, a, b));
    this.damage = 0;
    this.awake = 0;
    this.revision = 0;
  }
  hit(x, y, z, dx, dz, speed, shellYield = 1.5) {
    // Sheet metal yields early; deeper intrusion meets the reinforced chassis.
    const yieldSpeed = Math.max(0, speed - shellYield) / this.shellStiffness;
    if (!yieldSpeed) return;
    const crush = Math.min(
      1.38,
      0.11 * Math.min(6, yieldSpeed) + 0.054 * Math.max(0, yieldSpeed - 6),
    );
    this.previousRest.set(this.rest);
    let frameBent = false;
    for (let i = 0; i < base.length; i += 3) {
      const dist =
        (base[i] - x) ** 2 +
        (base[i + 1] - y) ** 2 +
        (base[i + 2] - z) ** 2;
      const weight = Math.exp(-dist / 1.55);
      const cabin = Math.abs(base[i + 2]) < 1.22;
      const localLoad = speed * Math.sqrt(weight) / (cabin ? this.cabinStiffness : this.frameStiffness);
      const node = i / 3;
      // Repeated overloads weaken only the nearby rails. Small taps stay elastic.
      const resistance = 14 - 5 * this.frameFatigue[node];
      const bend = Math.max(0, localLoad - resistance) * 0.018;
      this.frameFatigue[node] = Math.min(
        1,
        this.frameFatigue[node] + Math.max(0, localLoad - 8) ** 2 / 600,
      );
      if (bend > 0) {
        this.frameOffset[i] = clamp(
          this.frameOffset[i] + dx * bend,
          -0.55,
          0.55,
        );
        this.frameOffset[i + 2] = clamp(
          this.frameOffset[i + 2] + dz * bend,
          -0.55,
          0.55,
        );
        frameBent = true;
      }
      const upper = base[i + 1] > 0.8,
        buckle = (upper && !cabin ? 0.28 : -0.03) * Math.min(1, crush);
      for (let k = 0; k < 3; k++) {
        const dir = k === 0 ? dx : k === 1 ? buckle : dz;
        const indent = dir * crush * weight;
        const travel = k === 0 ? (cabin ? (upper ? .26 : .42) : .72)
          : k === 1 ? (upper && cabin ? .15 : .35)
          : (cabin ? .30 : 1.0);
        // Sheet-metal travel is relative to the yielded frame, so structural
        // collapse can still move both surfaces under sufficiently heavy load.
        const frame = this.frameOffset[i + k],
          current = this.rest[i + k] - base[i + k] - frame;
        // Light repeated contacts can make a shallow permanent dent, but do
        // not keep crushing a panel indefinitely without a stronger impact.
        const applied = speed <= 3.5 && current * indent >= 0
          ? Math.sign(indent) * Math.min(Math.abs(indent), Math.max(0, .08 - Math.abs(current)))
          : indent;
        this.rest[i + k] = base[i + k] + frame + clamp(current + applied, -travel, travel);
        this.velocity[i + k] += applied * 16;
      }
    }
    // Force scratch is overwritten at the start of each integration step.
    const candidate = this.forces;
    if (frameBent) {
      for (let i = 0; i < base.length; i++) candidate[i] = base[i] + this.frameOffset[i];
      preserveVolume(candidate, this.frame);
      for (let i = 0; i < base.length; i++) this.frameOffset[i] = candidate[i] - base[i];
    }
    constrain(this.rest, this.frameOffset);
    preserveVolume(this.rest, this.previousRest, null, frameBent ? candidate : null, this.frame);
    if (frameBent) {
      for (let i = 0; i < base.length; i++) {
        if (candidate[i] === this.frame[i]) continue;
        this.frameRevision++;
        this.frame.set(candidate);
        break;
      }
      for (let i = 0; i < base.length; i++) this.frameOffset[i] = this.frame[i] - base[i];
    }
    beams.forEach(([a, b], i) => {
      this.lengths[i] = length(this.rest, a, b);
    });
    // Cosmetic yielding starts before the hit costs the car performance.
    const structuralCrush = clamp((speed - 2.2) * 0.067, 0, 1.38);
    this.damage = clamp(this.damage + structuralCrush * 0.26, 0, 1);
    this.awake = 1.15;
  }
  step(dt) {
    if (this.awake <= 0) return;
    this.awake -= dt;
    const p = this.points,
      r = this.rest,
      v = this.velocity,
      f = this.forces;
    for (let i = 0; i < p.length; i++) f[i] = (r[i] - p[i]) * 150 - v[i] * 16;
    for (let j = 0; j < beams.length; j++) {
      const [a, b] = beams[j],
        len = length(p, a, b);
      const force = ((len - this.lengths[j]) * 105) / Math.max(0.01, len);
      for (let k = 0; k < 3; k++) {
        const delta = (p[b + k] - p[a + k]) * force;
        f[a + k] += delta;
        f[b + k] -= delta;
      }
    }
    for (let i = 0; i < p.length; i++) {
      v[i] += f[i] * dt;
      p[i] += v[i] * dt;
      if (this.awake <= 0) p[i] = r[i];
    }
    constrain(p, this.frameOffset, v);
    preserveVolume(p, r, v);
    for (let i = 0; i < p.length; i++) this.offset[i] = p[i] - base[i];
    this.revision++;
  }
}
export function skinWeights(x, y, z) {
  const gx = clamp(x / 1.06 + 1, 0, 2),
    gy = clamp((y - 0.14) / 1.49, 0, 1),
    gz = clamp(z / 1.21 + 2, 0, 4);
  const ix = Math.min(1, Math.floor(gx)),
    iz = Math.min(3, Math.floor(gz)),
    out = [];
  for (let k = 0; k < 2; k++)
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        out.push([
          3 * id(ix + i, j, iz + k),
          (i ? gx - ix : 1 - gx + ix) *
            (j ? gy : 1 - gy) *
            (k ? gz - iz : 1 - gz + iz),
        ]);
      }
  return out;
}
