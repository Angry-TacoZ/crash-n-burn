import assert from "node:assert/strict";
import { Race, DT, readyPhysics } from "../src/race.js";
import { shedPanel } from "../src/panels.js";
import { circuits } from "../src/circuits.js";

await readyPhysics;
// A wheel centered between the approaching car's tires must hit the chassis.
for (const [track, speed] of [
  [circuits[0], 30],
  [circuits[1], 72],
]) {
  const race = new Race(track),
    car = race.player,
    start = 180;
  try {
    while (race.phase === "rolling") race.step();
    race.place(car, start, 0, speed);
    const p = track.sample(start + 7);
    const part = shedPanel(race.cars[1], "wheel0", { x: 0, speed: 0 }, track);
    part.position.set(p.x, p.y + 0.37, p.z);
    part.orient.copy(car.body.rotation());
    part.velocity.set(0, 0, 0);
    part.spin.set(0, 0, 0);
    part.age = 25;
    race.debris.push(part);
    let deepest = 0,
      near = false;
    for (let i = 0; i < 24; i++) {
      race.step();
      const shape = race.debrisContacts.cars.get(car)[0];
      const hit = shape.contactCollider(part.collider, 0.1);
      if (hit) {
        near = true;
        deepest = Math.min(deepest, hit.distance);
      }
    }
    const travel = Math.hypot(part.position.x - p.x, part.position.z - p.z);
    console.log({ track: track.id, speed, deepest, travel, near });
    assert.ok(near && travel > 2 && deepest > -0.005);
    assert.ok(race.debris.includes(part) && part.body.isValid());
  } finally {
    race.dispose();
  }
}
