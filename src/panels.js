import { chassisPose } from "./ground.js";
import { Vector3 } from "three";

// Each anchor is also the pivot for its Blender panel. Collider dimensions are half extents.
export const panelSpecs = {
  hood: { center: [0, 0.89, 1.44], half: [0.92, 0.055, 0.49], strength: 21 },
  nose: { center: [0, 0.53, 2.15], half: [1, 0.34, 0.28], strength: 13 },
  tail: { center: [0, 0.65, -2.2], half: [1, 0.47, 0.29], strength: 12 },
  doorL: {
    center: [1.01, 0.52, -0.02],
    half: [0.085, 0.4, 0.93],
    strength: 10,
  },
  doorR: {
    center: [-1.01, 0.52, -0.02],
    half: [0.085, 0.4, 0.93],
    strength: 10,
  },
};
for (let i = 0; i < 4; i++) {
  panelSpecs["wheel" + i] = {
    center: [(i % 2 ? 1 : -1) * 0.94, 0.36, i < 2 ? -1.48 : 1.43],
    half: [0.16, 0.355, 0.355],
    strength: 29,
  };
  panelSpecs["tire" + i] = { ...panelSpecs["wheel" + i], strength: 20 };
}

// Permanent mount fatigue starts above the endurance limit; a single overload
// or several smaller hits can break the same fasteners.
export function stressPart(car, key, load) {
  const ratio = load / panelSpecs[key].strength;
  const fatigue = (car.panelLoad[key] || 0) + Math.max(0, ratio - 0.38) ** 2;
  car.panelLoad[key] = Math.min(1.25, fatigue);
  return ratio >= 1 || fatigue >= 1.25;
}

export function struckPanel(x, z) {
  if (z > 1.22) return "nose";
  if (z < -1.22) return "tail";
  return x >= 0 ? "doorL" : "doorR";
}

export function shedPanel(car, key, hit, track) {
  const spec = panelSpecs[key],
    point = new Vector3(...spec.center);
  if (/^(wheel|tire)/.test(key)) {
    const mount = car.tires[Number(key.at(-1))].mount;
    point.x += mount[0];
    point.z += mount[2];
  }
  const pose = chassisPose(track, car),
    orient = pose.rotation.clone();
  point.applyQuaternion(orient).add(new Vector3(car.x, pose.y, car.z));
  const side =
    key === "doorR" ? -1 : key === "doorL" ? 1 : Math.sign(hit.x) || 1;
  const impulse = Math.min(7, hit.speed * 0.24);
  const local = new Vector3(
    side * impulse * 0.5,
    1.8 + impulse * 0.4,
    (key === "nose" ? 1 : key === "tail" ? -1 : 0) * impulse * 0.38,
  ).applyQuaternion(orient);
  const velocity = car.body.linvel();
  const corner = /^(wheel|tire)/.test(key) ? Number(key.at(-1)) : -1;
  if (corner < 0)
    (car.releasedOffsets ??= new Map()).set(key, car.cage.offset.slice());
  return {
    car: car.i,
    key,
    s: car.s,
    position: point,
    orient,
    half: spec.half,
    radius:
      corner < 0
        ? 0
        : car.lostParts.has("tire" + corner) && key.startsWith("wheel")
          ? 0.24
          : 0.355 * (0.7 + 0.3 * car.tires[corner].pressure),
    velocity: local.add(new Vector3(velocity.x * 0.75, 0, velocity.z * 0.75)),
    spin: new Vector3(
      2.3 + impulse * 0.52,
      side * 1.4,
      side * (2 + impulse * 0.65),
    ),
    age: 0,
    settled: false,
  };
}
