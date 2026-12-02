import { clamp } from "./circuits.js";

export const tireNames = ["RR", "LR", "RF", "LF"];
export const newTires = () =>
  tireNames.map(() => ({
    wear: 0,
    pressure: 1,
    leak: 0,
    cut: false,
    skid: 0,
    grip: 1,
    mount: [0, 0, 0],
  }));

export function rollTire(tire, distance, slip, load, braking, dt) {
  const scrub = Math.abs(slip);
  tire.wear = Math.min(
    1,
    tire.wear +
      (distance / 55000) *
        (1 + 8 * Math.min(1.7, scrub) + braking * braking) *
        load,
  );
  if (tire.wear === 1) tire.leak = Math.max(tire.leak, 0.065);
  tire.pressure = Math.max(0, tire.pressure - tire.leak * dt);
  tire.grip = (1 - 0.34 * tire.wear ** 1.5) * (0.18 + 0.82 * tire.pressure);
  tire.skid = clamp(((scrub * distance) / dt - 3.3) / 11, 0, 1);
}
export function strikeDebris(tire, key, speed, random) {
  const sharpness = key.startsWith("tire")
    ? 0
    : key.startsWith("wheel")
      ? 0.035
      : key === "hood"
        ? 0.38
        : 0.26;
  const chance = clamp(
    sharpness * (0.35 + speed / 38) * (0.8 + 0.7 * tire.wear),
    0,
    0.8,
  );
  if (speed >= 2 && chance && random() < chance) {
    tire.cut = true;
    tire.leak = Math.max(tire.leak, 0.22);
  }
}
