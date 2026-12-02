import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { Race, DT, readyPhysics, FIELD } from "../src/race.js";
import { circuits } from "../src/circuits.js";
import { mapPad } from "../src/input.js";

await readyPhysics;
const record = {
  revision: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  node: process.version,
  configuration: {
    step: DT,
    field: FIELD,
    physics: "rapier3d-compat 0.21.0",
    seeds: [19, 41],
    timeoutSeconds: 330,
  },
  trials: [],
  checks: {},
};
const round = (n) => Math.round(n * 1000) / 1000;
const peak = (a) => Math.max(...a.map(Math.abs));
for (const track of circuits)
  for (const seed of record.configuration.seeds)
    for (const reference of [true, false]) {
      const race = new Race(track, 0, { allAI: true, reference, seed });
      const field = race.cars;
      assert.equal(field.length, 43);
      assert.equal(new Set(field.map((c) => c.number)).size, 43);
      const start = field.map((c) => c.s),
        startMs = performance.now();
      for (let i = 0; i < 330 / DT && race.phase !== "finished"; i++)
        race.step();
      const ms = performance.now() - startMs;
      console.log(
        track.id,
        seed,
        reference ? "fixed" : "passing",
        race.finishers.length,
        round(race.time),
        race.wallHits,
        race.yellowCount,
      );
      assert.equal(race.finishers.length, 43);
      assert.equal(new Set(field.map((c) => c.finish)).size, 43);
      assert.ok(
        field.every(
          (c, i) =>
            Number.isFinite(c.x + c.z + c.speed) &&
            c.s - start[i] > track.length,
        ),
      );
      assert.ok(
        race.flagHistory.includes("white") &&
          race.flagHistory.includes("checkered"),
      );
      assert.deepEqual(
        race.order.map((c) => c.finishLap),
        race.order.map((c) => c.finishLap).sort((a, b) => b - a),
      );
      assert.ok(reference ? race.passes === 0 : race.passes > 0);
      record.trials.push({
        track: track.id,
        seed,
        policy: reference ? "fixed lane" : "passing lanes",
        seconds: round(race.time),
        computeMs: round(ms),
        laneDecisions: race.passes,
        contacts: race.contacts,
        wallHits: race.wallHits,
        cautions: race.yellowCount,
        flags: race.flagHistory,
        results: race.order.map((c) => ({
          id: c.i,
          number: c.number,
          position: c.finish,
          laps: c.finishLap,
          finishSeconds: round(c.finishTime),
          bestLap: round(c.best),
          damage: round(c.cage.damage),
          rejoins: c.rejoins,
          progressMetres: round(c.s - start[c.i]),
        })),
      });
      race.dispose();
    }
// Controlled impact. Change only the velocity toward the outside wall on the same straight.
for (const speed of [1.2, 24]) {
  const race = new Race(circuits[0]);
  while (race.phase === "rolling") race.step();
  const p = race.player;
  const station = race.track.length / 2;
  race.place(p, station, race.track.wallOffset(station, 1) - 1.25, 0);
  const tangent = race.track.sample(station);
  p.body.setLinvel(
    { x: -tangent.tz * speed, y: 0, z: tangent.tx * speed },
    true,
  );
  for (let i = 0; i < 180; i++) race.step();
  const dent = peak(p.cage.offset);
  record.checks["wall " + speed] = {
    damage: p.cage.damage,
    dentMetres: dent,
    incidents: race.yellowCount,
    wallHits: race.wallHits,
    wallTouches: race.wallTouches,
  };
  assert.ok(race.wallTouches > 0);
  if (speed > 10) {
    assert.ok(dent > 0.15 && p.cage.damage > 0.05);
    assert.equal(race.phase, "green");
    const impacted = p.cage.rest,
      opposite = [0, 0];
    for (let z = 0; z < 5; z++)
      for (let y = 0; y < 2; y++)
        for (const x of [0, 2]) {
          const i = 3 * (x + 3 * (y + 2 * z));
          opposite[x / 2] += Math.abs(impacted[i] - (x - 1) * 1.06);
        }
    assert.ok(opposite[0] > opposite[1] * 2);
    assert.ok(p.lostParts.has("doorR"));
    record.checks.impactedSideDisplacement = opposite;
    const order = race.order.map((c) => c.i);
    while (race.phase === "yellow") race.step();
    assert.deepEqual(
      order,
      race.order.map((c) => c.i),
    );
    assert.equal(race.phase, "green");
    assert.ok(peak(p.cage.offset) > 0.15);
  } else {
    assert.equal(race.yellowCount, 0);
    assert.equal(p.cage.damage, 0);
  }
  race.dispose();
}
// Hold a stopped car on the racing line after a recorded incident. Conditions to race control
// are deterministic here so the minor-contact and isolated-wall tests can exercise the opposite decision.
const obstruction = new Race(circuits[0], 0, { reference: true });
while (obstruction.phase === "rolling") obstruction.step();
const victim = obstruction.cars[0];
const drive = obstruction.autoDrive.bind(obstruction);
obstruction.autoDrive = (c) =>
  c === victim ? { gas: 0, brake: 1, steer: 0 } : drive(c);
obstruction.place(victim, 420, -2, 0);
victim.incidentUntil = obstruction.time + 3;
obstruction.place(obstruction.player, 386, -2, 21);
for (let i = 0; i < 100 && obstruction.phase === "green"; i++)
  obstruction.step({ gas: 0.3, steer: 0, brake: 0 });
assert.equal(obstruction.phase, "yellow");
const incidentPosition = victim.s;
for (let i = 0; i < 90; i++) obstruction.step({ gas: 0, steer: 0, brake: 0.2 });
assert.equal(obstruction.phase, "yellow");
assert.equal(victim.yellowCrossing, null);
assert.ok(Math.abs(victim.s - incidentPosition) < 30);
obstruction.autoDrive = drive;
obstruction.allAI = true;
for (let i = 0; i < 180 * 60 && obstruction.phase === "yellow"; i++)
  obstruction.step();
assert.equal(obstruction.phase, "regroup");
assert.ok(obstruction.cars.every((c) => c.yellowCrossing !== null));
const ordering = [...obstruction.cars]
  .sort(
    (a, b) =>
      b.yellowLine - a.yellowLine || a.yellowCrossing - b.yellowCrossing,
  )
  .map((c) => c.i);
while (obstruction.phase === "regroup") obstruction.step();
assert.deepEqual(
  obstruction.order.map((c) => c.i),
  ordering,
);
record.checks.blockedLane = {
  flags: obstruction.flagHistory,
  scenario: "recent incident + stationary car + closing traffic",
};
obstruction.dispose();
const stopped = new Race(circuits[0]);
while (stopped.phase === "rolling") stopped.step();
stopped.place(stopped.player, 65, -2.05, 0);
for (let i = 0; i < 1800; i++) stopped.step({ gas: 0, brake: 1, steer: 0 });
const passed = stopped.cars.filter(
  (c) => c.i !== stopped.player.i && c.s > stopped.player.s,
).length;
assert.ok(passed > 30);
record.checks.stoppedTraffic = {
  passed,
  field: 43,
  playerMetres: round(stopped.player.s),
  laneDecisions: stopped.passes,
};
stopped.dispose();
const pad = {
  axes: [0.56],
  buttons: Array.from({ length: 17 }, () => ({ value: 0 })),
};
pad.buttons[7].value = 0.6;
pad.buttons[6].value = 0.25;
const mapped = mapPad(pad);
assert.ok(mapped.steer > 0.35 && mapped.steer < 0.49);
assert.equal(mapped.gas, 0.6);
assert.equal(mapped.brake, 0.25);
for (const p of [
  null,
  {},
  { axes: [Infinity], buttons: [null] },
  { axes: [0.05] },
])
  assert.deepEqual(mapPad(p), { gas: 0, brake: 0, steer: 0, back: false });
record.checks.pad = {
  input: { axis: 0.56, RT: 0.6, LT: 0.25 },
  mapped,
  malformedAndDeadzoneCases: 4,
};
const repeated = new Race(circuits[0], 0, { allAI: true, seed: 19 });
while (repeated.phase !== "finished" && repeated.time < 330) repeated.step();
const original = record.trials.find(
  (t) => t.track === "oval" && t.seed === 19 && t.policy === "passing lanes",
);
assert.deepEqual(
  repeated.order.map((c) => [c.i, round(c.finishTime)]),
  original.results.map((c) => [c.id, c.finishSeconds]),
);
record.checks.repeat = "identical 43-car classification and crossing times";
repeated.dispose();
const dest = process.argv[2] || "output/simulation.json";
fs.mkdirSync(new URL("../output/", import.meta.url), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(record, null, 2) + "\n");
console.table(
  record.trials.map(
    ({
      track,
      seed,
      policy,
      seconds,
      contacts,
      wallHits,
      cautions,
      laneDecisions,
    }) => ({
      track,
      seed,
      policy,
      seconds,
      contacts,
      wallHits,
      cautions,
      laneDecisions,
    }),
  ),
);
console.log(record.checks);
