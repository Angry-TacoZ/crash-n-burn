import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { Race, readyPhysics, DT } from "../src/race.js";
import { circuits } from "../src/circuits.js";
import { mapPad } from "../src/input.js";

await readyPhysics;
const track = circuits[0];
const out = {
  revision: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  steering: [],
  impacts: [],
};
for (const axis of [0, 0.05, 0.1, 0.2, 0.35, 0.55, 0.75, 1, -0.2]) {
  const race = new Race(track);
  const car = race.player;
  race.place(car, 40, 0, 27);
  const input = mapPad({ axes: [axis], buttons: [] });
  for (let i = 0; i < 30; i++) race.driveCar(car, input);
  out.steering.push({ axis, command: input.steer, yaw: car.body.angvel().y });
  race.dispose();
}
for (const [name, normal, along] of [
  ["light rub", 1.2, 18],
  ["moderate wall", 9, 24],
  ["heavy wall", 24, 8],
  ["nose impact", 22, 0],
  ["tail impact", 22, 0],
  ["severe impact", 38, 0],
]) {
  const race = new Race(track);
  while (race.phase === "rolling") race.step();
  const station = track.length / 2,
    c = race.player,
    p = track.sample(station);
  race.place(
    c,
    station,
    track.wallOffset(station, 1) - (name.includes("impact") ? 3.92 : 1.3),
    0,
  );
  if (name.includes("impact")) {
    const yaw =
      Math.atan2(-p.tz, p.tx) + (name === "tail impact" ? Math.PI : 0);
    c.yaw = yaw;
    c.body.setRotation(
      { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      true,
    );
  }
  c.body.setLinvel(
    { x: p.tx * along - p.tz * normal, y: 0, z: p.tz * along + p.tx * normal },
    true,
  );
  const trace = [];
  for (let i = 0; i < 96; i++) {
    race.step();
    if ([5, 15, 30, 60, 95].includes(i))
      trace.push({
        frame: i + 1,
        phase: race.phase,
        d: c.d,
        s: c.s,
        speed: c.speed,
        damage: c.cage.damage,
        crush: Math.max(...c.cage.offset.map(Math.abs)),
        parts: [...(c.lostParts || [])],
      });
  }
  const end=trace.at(-1);
  assert.equal(race.yellowCount,0);
  if(name==="light rub") assert.equal(end.parts.length,0);
  if(name==="moderate wall")assert.ok(end.crush>.18 && end.parts.length===0);
  if(name==="heavy wall")assert.ok(end.parts.some(k=>k.startsWith("door")));
  if(name==="nose impact")assert.ok(end.parts.includes("nose")&&end.parts.includes("hood"));
  if(name==="tail impact")assert.ok(end.parts.includes("tail"));
  if(name==="severe impact")assert.ok(end.parts.some(k=>k.startsWith("wheel")));
  assert.ok(race.debris.every(p=>Number.isFinite(p.position.length()) && p.age>0));
  out.impacts.push({
    name,
    normal,
    along,
    wallTouches: race.wallTouches,
    flags: race.flagHistory,
    trace,
  });
  race.dispose();
}
fs.writeFileSync(
  process.argv[2] || "output/handling.json",
  JSON.stringify(out, null, 2) + "\n",
);
console.table(out.steering);
console.table(
  out.impacts.map((v) => ({
    name: v.name,
    flags: v.flags.join("/"),
    crush: v.trace.at(-1).crush,
    parts: v.trace.at(-1).parts.join(","),
  })),
);
