import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { Race, DT, readyPhysics, FIELD } from "../src/race.js";
import { circuits } from "../src/circuits.js";

await readyPhysics;

const dest = process.argv[2] || "verification/ai-dynamics/eval.json";
const round = (n) => Math.round(n * 1000) / 1000;
const mean = (arr) =>
  arr.length ? round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

const record = {
  revision: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  node: process.version,
  configuration: {
    step: DT,
    field: FIELD,
    seeds: [19, 41, 73, 107],
    timeoutSeconds: 330,
  },
  trials: [],
  checks: {},
};

for (const track of circuits) {
  for (const seed of record.configuration.seeds) {
    const race = new Race(track, 0, { allAI: true, reference: false, seed });
    const start = race.cars.map((c) => c.s);
    const startMs = performance.now();
    for (let i = 0; i < 330 / DT && race.phase !== "finished"; i++) {
      race.step();
    }
    const computeMs = round(performance.now() - startMs);

    const perStyle = {};
    for (const c of race.cars) {
      const key = c.style?.name || "uniform";
      (perStyle[key] ??= []).push(c);
    }
    const styleSummary = {};
    for (const [key, group] of Object.entries(perStyle)) {
      styleSummary[key] = {
        count: group.length,
        meanBestLap: mean(group.filter((c) => c.best > 0).map((c) => c.best)),
        meanPasses: mean(group.map((c) => c.passes ?? 0)),
        meanMistakes: mean(group.map((c) => c.mistakeCount ?? 0)),
        meanDamage: mean(group.map((c) => c.cage.damage)),
        meanRejoins: mean(group.map((c) => c.rejoins)),
        meanFinish: mean(group.map((c) => c.finish || FIELD)),
        meanMaxSlide: mean(group.map((c) => c.maxRearSlide ?? c.rearSlide ?? 0)),
      };
    }

    const bestLaps = race.cars
      .filter((c) => c.best > 0)
      .map((c) => c.best)
      .sort((a, b) => a - b);
    const fastestLap = bestLaps[0] ? round(bestLaps[0]) : 0;
    const medianLap = bestLaps.length
      ? round(bestLaps[Math.floor(bestLaps.length / 2)])
      : 0;
    const maxRearSlide = round(
      Math.max(...race.cars.map((c) => c.maxRearSlide ?? c.rearSlide ?? 0)),
    );
    const carsWithSlide = race.cars.filter(
      (c) => (c.maxRearSlide ?? c.rearSlide ?? 0) > 0.05,
    ).length;

    const allFinite = race.cars.every((c, idx) =>
      Number.isFinite(c.x + c.z + c.speed) && c.s - start[idx] > track.length,
    );

    record.trials.push({
      track: track.id,
      seed,
      seconds: round(race.time),
      computeMs,
      finishers: race.finishers.length,
      allFiniteAndAdvanced: allFinite,
      fastestLap,
      medianLap,
      maxRearSlide,
      carsWithSlide,
      flags: race.flagHistory,
      contacts: race.contacts,
      wallHits: race.wallHits,
      cautions: race.yellowCount,
      laneDecisions: race.passes,
      mistakes: race.mistakes ?? 0,
      perStyle: styleSummary,
      results: race.order.map((c) => ({
        id: c.i,
        number: c.number,
        style: c.style?.name || "uniform",
        position: c.finish,
        laps: c.finishLap,
        finishSeconds: round(c.finishTime),
        bestLap: round(c.best),
        maxRearSlide: round(c.maxRearSlide ?? c.rearSlide ?? 0),
        passes: c.passes ?? 0,
        mistakes: c.mistakeCount ?? 0,
        damage: round(c.cage.damage),
        rejoins: c.rejoins,
      })),
    });
    race.dispose();
  }
}

// Stopped-car edge case
{
  const stopped = new Race(circuits[0], 0, { seed: 19 });
  while (stopped.phase === "rolling") stopped.step();
  stopped.place(stopped.player, 65, -2.05, 0);
  for (let i = 0; i < 1800; i++) {
    stopped.step({ gas: 0, brake: 1, steer: 0 });
  }
  const passed = stopped.cars.filter(
    (c) => c.i !== stopped.player.i && c.s > stopped.player.s,
  ).length;
  record.checks.stoppedCar = {
    passed,
    contacts: stopped.contacts,
    laneDecisions: stopped.passes,
    mistakes: stopped.mistakes ?? 0,
  };
  stopped.dispose();
}

// Determinism / repeatability check
{
  const a = new Race(circuits[0], 0, { allAI: true, seed: 19 });
  const b = new Race(circuits[0], 0, { allAI: true, seed: 19 });
  while (a.phase !== "finished" && a.time < 330) a.step();
  while (b.phase !== "finished" && b.time < 330) b.step();
  const orderA = a.order.map((c) => [c.i, round(c.finishTime)]);
  const orderB = b.order.map((c) => [c.i, round(c.finishTime)]);
  assert.deepEqual(orderA, orderB);
  assert.equal(a.mistakes ?? 0, b.mistakes ?? 0);
  record.checks.repeatability = {
    identical: true,
    mistakes: a.mistakes ?? 0,
  };
  a.dispose();
  b.dispose();
}

// Damaged / low-grip guardrail case
{
  const damaged = new Race(circuits[0], 0, { allAI: true, seed: 19 });
  while (damaged.phase === "rolling") damaged.step();
  const target =
    damaged.cars.find((c) => c.i !== 12 && c.style?.name === "erratic") ||
    damaged.cars.find((c) => c.i !== 12);
  target.cage.damage = 0.7;
  for (let i = 0; i < 600; i++) damaged.step();
  record.checks.damagedGuardrail = {
    carId: target.i,
    style: target.style?.name || "uniform",
    mistakeCount: target.mistakeCount ?? 0,
    finite: Number.isFinite(target.x + target.z + target.speed),
  };
  damaged.dispose();
}

// Malformed seed edge case
{
  let result;
  let mal = null;
  try {
    mal = new Race(circuits[0], 0, { allAI: true, seed: Number.NaN });
    for (let i = 0; i < 600; i++) mal.step();
    const finite = mal.cars.every((c) =>
      Number.isFinite(c.x + c.z + c.speed + (c.targetPace ?? 0)),
    );
    result = { ok: finite, finite, error: null };
  } catch (e) {
    result = { ok: false, finite: false, error: e.message };
  } finally {
    mal?.dispose();
  }
  record.checks.malformedSeed = result;
}

fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(record, null, 2) + "\n");

console.table(
  record.trials.map(
    ({
      track,
      seed,
      seconds,
      computeMs,
      finishers,
      contacts,
      wallHits,
      cautions,
      laneDecisions,
      mistakes,
    }) => ({
      track,
      seed,
      seconds,
      computeMs,
      finishers,
      contacts,
      wallHits,
      cautions,
      laneDecisions,
      mistakes,
    }),
  ),
);
console.log("checks:", record.checks);
