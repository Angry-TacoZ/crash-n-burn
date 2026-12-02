import assert from "node:assert/strict";
import fs from "node:fs";
import { Race, DT, readyPhysics } from "../src/race.js";
import { circuits, angle } from "../src/circuits.js";
import { deadzone } from "../src/input.js";
await readyPhysics;
// A uniform skidpad isolates the actual tire/body integration from walls, traffic and grass.
// Hold the specified pad input for 2.5 seconds, then unwind for one second.
const results = [];
for (let model = 0; model < 3; model++) {
  for (const [surface, bank, mph, stick, gas, brake] of [
    ["flat coast", 0, 65, 0.75, 0, 0],
    ["flat power", 0, 70, 0.82, 0.8, 0],
    ["flat trail brake", 0, 75, -0.85, 0, 0.45],
    ["flat full stick", 0, 80, 1, 0.45, 0],
    ["banked entry", 26, 95, -0.78, 0.75, 0],
    ["banked brake", 26, 95, -0.85, 0, 0.35],
  ]) {
    const race = new Race(circuits[1], model),
      c = race.player;
    race.world.forEachCollider((col) => {
      if (col.handle !== c.collider.handle) col.setEnabled(false);
    });
    race.place(c, 70, 0, mph / 2.23694);
    c.surface = { ...c.surface, grade: 0, bank: (bank * Math.PI) / 180 };
    const start = c.yaw;
    let peak = 0,
      exit = 0,
      entryYaw = 0;
    for (let i = 0; i < 210; i++) {
      c.surface.tx = Math.sin(c.yaw);
      c.surface.tz = Math.cos(c.yaw);
      race.driveCar(c, {
        steer: i < 150 ? deadzone(stick) : 0,
        gas: i < 150 ? gas : 0.12,
        brake: i < 150 ? brake : 0,
      });
      race.world.step();
      const p = c.body.translation(),
        v = c.body.linvel(),
        q = c.body.rotation();
      c.x = p.x;
      c.z = p.z;
      c.yaw = 2 * Math.atan2(q.y, q.w);
      c.speed = Math.hypot(v.x, v.z);
      c.forward = v.x * Math.sin(c.yaw) + v.z * Math.cos(c.yaw);
      exit = (Math.abs(angle(Math.atan2(v.x, v.z) - c.yaw)) * 180) / Math.PI;
      peak = Math.max(peak, exit);
      if (i === 60) entryYaw = (Math.abs(angle(c.yaw - start)) * 180) / Math.PI;
    }
    results.push({
      car: c.spec.key,
      surface,
      bank,
      mph,
      stick,
      gas,
      brake,
      peak,
      exit,
      entryYaw,
    });
    race.dispose();
  }
}
fs.writeFileSync(process.argv[2], JSON.stringify(results, null, 2) + "\n");
console.table(
  results.map(({ car, surface, peak, exit, entryYaw }) => ({
    car,
    surface,
    peak: +peak.toFixed(1),
    exit: +exit.toFixed(1),
    entryYaw: +entryYaw.toFixed(1),
  })),
);

if (!process.argv.includes("--baseline"))
  for (const r of results) {
    assert.ok(r.peak < 10 && r.exit < 1 && r.entryYaw > 10, JSON.stringify(r));
  }
