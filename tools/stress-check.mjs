import assert from "node:assert/strict";
import { Cage } from "../src/softbody.js";
import { Race, readyPhysics, DT } from "../src/race.js";
import { circuits } from "../src/circuits.js";
import { stressPart, shedPanel } from "../src/panels.js";
import { rollTire, newTires } from "../src/tires.js";

const max = (a) => Math.max(...a.map(Math.abs));
function impact(speed, hits = 1) {
  const c = new Cage();
  for (let i = 0; i < hits; i++) c.hit(0.92, 0.48, 1.38, -1, 0, speed);
  for (let i = 0; i < 90; i++) c.step(DT);
  return { shell: max(c.offset), frame: max(c.frameOffset) };
}
const rub = impact(4),
  heavy = impact(26),
  repeated = impact(13, 12);
assert.ok(rub.shell > 0.05 && rub.frame === 0);
assert.ok(heavy.frame > 0.05 && heavy.frame < heavy.shell);
assert.ok(repeated.frame > 0 && impact(13).frame === 0);
const fasteners = { panelLoad: {} };
let hits = 0;
while (++hits < 20 && !stressPart(fasteners, "doorL", 8)) {}
assert.ok(hits > 1 && hits < 20 && !fasteners.panelLoad.doorR);
function runTread(slip, distance) {
  const tire = newTires()[0];
  for (let i = 0; i < 6000; i++)
    rollTire(tire, distance / 6000, slip, 1, 0, DT);
  return tire;
}
const parked = runTread(1, 0),
  rolling = runTread(0, 3000),
  sliding = runTread(0.35, 3000);
assert.equal(parked.wear, 0);
assert.equal(rolling.skid, 0);
assert.ok(
  sliding.wear > rolling.wear * 2 &&
    sliding.grip < rolling.grip &&
    sliding.skid > 0,
);
await readyPhysics;
const track = circuits[1];
function cross(key, roll, height = 0, offset = 0) {
  const r = new Race(track),
    c = r.player;
  try {
    r.place(c, 40, 0, 30);
    r.phase = "green";
    const part = shedPanel(c, key, { x: 1, speed: 8 }, track);
    const x = c.x + 0.94 * Math.cos(c.yaw) + 4.2 * Math.sin(c.yaw);
    const z = c.z - 0.94 * Math.sin(c.yaw) + 4.2 * Math.cos(c.yaw);
    const loc = track.project(x, z, c.s);
    part.position.set(
      x + offset,
      track.sample(loc.s, loc.d).y + 0.025 + height,
      z,
    );
    part.orient.copy(c.body.rotation());
    part.age = 25;
    part.velocity.set(0, 0, 0);
    part.spin.set(0, 0, 0);
    r.debris.push(part);
    let trials = 0;
    r.debrisRandom = () => {
      trials++;
      return roll;
    };
    for (let step = 0; step < 7; step++) r.step();
    assert.ok(r.debris.includes(part) && part.body);
    const leak = c.tires[3].leak;
    for (let i = 0; i < 300; i++) rollTire(c.tires[3], 0.4, 0, 1, 0, DT);
    return {
      leak,
      trials,
      kicked: Math.hypot(part.velocity.x, part.velocity.z) > 1,
      pressure: c.tires[3].pressure,
    };
  } finally {
    r.dispose();
  }
}
const cut = cross("hood", 0),
  escaped = cross("hood", 0.999),
  rubber = cross("tire0", 0);
assert.ok(cut.leak > 0 && cut.pressure === 0 && cut.kicked && cut.trials === 1);
assert.ok(escaped.kicked && !escaped.leak && escaped.trials === 1);
assert.ok(rubber.kicked && !rubber.leak && rubber.trials === 0);
assert.equal(cross("hood", 0, 3).trials, 0);
assert.equal(cross("hood", 0, 0, 4).trials, 0);
console.log(
  JSON.stringify(
    {
      rub,
      heavy,
      repeated,
      hits,
      tread: { rolling: rolling.wear, sliding: sliding.wear },
      cut,
      escaped,
      rubber,
    },
    null,
    2,
  ),
);
