import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { execFileSync } from "node:child_process";
const dir = process.env.RACE_SOURCE || "src";
const { Race, DT, readyPhysics, neutral } = await import(
  pathToFileURL(path.resolve(dir, "race.js"))
);
const { circuits, angle } = await import(
  pathToFileURL(path.resolve(dir, "circuits.js"))
);
await readyPhysics;
const report = {
  revision: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  cases: [],
};
// The same approach-speed magnitude at different contact locations. Neutral victim throughout.
// Only include rotation before a secondary wall impact. All velocity changes come from the physics step.
for (const model of [0, 1, 2])
  for (const [kind, offset, sideways, extra] of [
    ["straight bump", -5.02, 0, 8],
    ["left rear quarter", -2.82, -8, 0],
    ["right rear quarter", -2.82, 8, 0],
    ["door to door", 0, -8, 0],
    ["banked rear quarter", -2.82, -8, 0],
    ["banked no contact", -2.82, 0, 0],
  ]) {
    const banking = kind.startsWith("banked");
    const race = new Race(circuits[banking ? 0 : 1], model);
    while (race.phase === "rolling") race.step();
    const target = race.player,
      attacker = race.cars[0],
      s = banking ? race.track.length * 0.27 : 71,
      speed = 22;
    const drive = race.autoDrive.bind(race);
    race.autoDrive = (c) => (c === attacker ? neutral : drive(c));
    race.place(target, s, 0, speed);
    race.place(
      attacker,
      kind === "banked no contact" ? s - 75 : s + offset,
      sideways ? -Math.sign(sideways) * 2.32 : 0,
      speed + extra,
    );
    const t = attacker.surface,
      v = attacker.body.linvel();
    attacker.body.setLinvel(
      { x: v.x - t.tz * sideways, y: 0, z: v.z + t.tx * sideways },
      true,
    );
    const startYaw = target.yaw;
    let maxYaw = 0,
      maxRate = 0,
      peakV = 0;
    const samples = [];
    let peakSlip = 0;
    for (let i = 0; i < 60; i++) {
      const input = banking ? { steer: -0.36, gas: 0.15, brake: 0 } : neutral;
      race.step(input);
      const rotation = (angle(target.yaw - startYaw) * 180) / Math.PI,
        rate = target.body.angvel().y;
      peakSlip = Math.max(peakSlip, Math.abs(target.slip));
      maxYaw = Math.max(maxYaw, Math.abs(rotation));
      maxRate = Math.max(maxRate, Math.abs(rate));
      peakV = Math.max(peakV, target.forward - speed);
      if ([7, 15, 30, 45, 59].includes(i))
        samples.push({
          step: i + 1,
          rotation,
          rate,
          forward: target.forward,
          offset: target.d,
        });
    }
    report.cases.push({
      model: target.spec.key,
      massKg: target.body.mass(),
      kind,
      closing: 8,
      maxYaw,
      maxRate,
      peakV,
      peakSlip,
      samples,
    });
    race.dispose();
  }
if (!process.env.RACE_SOURCE)
  for (const model of ["kestrel", "vector", "hauler"]) {
    const by = Object.fromEntries(
      report.cases.filter((c) => c.model === model).map((c) => [c.kind, c]),
    );
    assert.ok(by["straight bump"].maxYaw < 6 && by["straight bump"].peakV > 2);
    for (const name of ["left rear quarter", "right rear quarter"])
      assert.ok(by[name].maxYaw > 75);
    assert.ok(
      by["banked rear quarter"].peakSlip > by["banked no contact"].peakSlip + 1,
    );
  }
fs.writeFileSync(
  process.argv[2] || "output/contact.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.table(
  report.cases.map(({ model, kind, maxYaw, maxRate, peakV }) => ({
    model,
    kind,
    degrees: +maxYaw.toFixed(1),
    rate: +maxRate.toFixed(2),
    push: +peakV.toFixed(2),
  })),
);
