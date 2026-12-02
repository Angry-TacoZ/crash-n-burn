import assert from "node:assert/strict";
import fs from "node:fs";
import { Race, readyPhysics, DT } from "../src/race.js";
import { circuits } from "../src/circuits.js";
import { shedPanel } from "../src/panels.js";
await readyPhysics;
const cases = [];
for (const offset of [-8, 8]) {
  const race = new Race(circuits[0], 0, { allAI: true });
  while (race.phase === "rolling") race.step();
  const length = race.track.length;
  for (const c of race.cars) {
    const d = (c.i % 2 ? 1 : -1) * 2.05,
      s = length + offset - Math.floor(c.i / 2) * 6.6 - (c.i % 2) * 0.75;
    race.place(c, s - (c.i === 42 ? length : 0), d, 26);
    c.lane = d;
  }
  const wreck = shedPanel(race.cars[1], "tail", { x: 0, speed: 1 }, race.track);
  const apron = race.track.sample(210, -13);
  wreck.position.set(apron.x, apron.y + 0.6, apron.z);
  wreck.age = 32;
  race.debris.push(wreck);
  race.caution();
  assert.equal(race.phase, "yellow");
  const lines = race.cars.map(
    (c) => (offset < 0 ? 1 : 2) * length - (c.i === 42 ? length : 0),
  );
  const crossings = new Map();
  const start = race.time;
  for (let i = 0; i < 60 * 160 && race.phase === "yellow"; i++) {
    const old = race.cars.map((c) => c.s);
    race.step();
    if (race.phase === "yellow")
      assert.ok(race.debris.includes(wreck) && wreck.body.isValid());
    for (const c of race.cars)
      if (!crossings.has(c.i) && old[c.i] < lines[c.i] && c.s >= lines[c.i]) {
        crossings.set(
          c.i,
          race.time - DT + (DT * (lines[c.i] - old[c.i])) / (c.s - old[c.i]),
        );
      }
    if (crossings.size < 43) assert.equal(race.phase, "yellow");
  }
  assert.equal(race.phase, "regroup");
  assert.ok(wreck.cleared && !wreck.body.isValid() && race.debris.length === 0);
  assert.equal(crossings.size, 43);
  const order = [...race.cars]
    .sort(
      (a, b) =>
        lines[b.i] - lines[a.i] || crossings.get(a.i) - crossings.get(b.i),
    )
    .map((c) => c.i);
  assert.deepEqual(
    race.order.map((c) => c.i),
    order,
  );
  const seconds = race.time - start;
  while (race.phase === "regroup") race.step();
  assert.equal(race.phase, "green");
  assert.equal(
    Math.floor(race.cars[0].s / length) - Math.floor(race.cars[42].s / length),
    1,
  );
  cases.push({ offset, seconds, order, scored: [...crossings] });
  race.dispose();
}
fs.writeFileSync(
  process.argv[2] || "output/race-back.json",
  JSON.stringify(cases, null, 2) + "\n",
);
console.table(
  cases.map(({ offset, seconds, order }) => ({
    offset,
    seconds,
    scored: order.length,
  })),
);
