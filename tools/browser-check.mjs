import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { circuits } from "../src/circuits.js";

const url = process.argv[2] || "http://127.0.0.1:4317";
const full = process.argv.includes("--finish"),
  out = "output/browser";
fs.mkdirSync(out, { recursive: true });
const errors = [],
  report = {
    url,
    viewport: [1280, 760],
    syntheticStandardGamepad: true,
    checks: {},
  };
const browser = await chromium.launch({ channel: "chromium", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(() => {
    const pad = (window.testPad = {
      id: "Synthetic standard Xbox mapping",
      connected: true,
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    });
    Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
    window.setButton = (i, v) => {
      pad.buttons[i] = { value: v, pressed: v > 0.5 };
    };
    window.pressTestButton = (i) => {
      window.setButton(i, 1);
      window.advanceTime(17);
      window.setButton(i, 0);
      window.advanceTime(17);
    };
  });
  await page.goto(url);
  await page.waitForSelector("#start:enabled");
  await page.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).mode === "garage",
  );
  const state = () =>
    page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const press = (i) => page.evaluate((i) => window.pressTestButton(i), i);
  const shot = (name) => page.screenshot({ path: out + "/" + name + ".png" });
  const advance = (ms) => page.evaluate((ms) => window.advanceTime(ms), ms);
  await shot("garage");
  await press(15);
  assert.equal((await state()).model, "Vector RS");
  await shot("sedan");
  await press(15);
  await press(13);
  assert.equal((await state()).track, "Kettle Ridge");
  await shot("pickup");
  await press(8);
  assert.equal((await state()).modal, "controls");
  await press(0);
  await press(0);
  assert.equal((await state()).field, 43);
  await shot("road-grid");
  await advance(3100);
  const road = await page.evaluate(() => {
    const read = () => JSON.parse(window.render_game_to_text());
    const a = read();
    window.setButton(7, 0.66);
    window.testPad.axes[0] = 0.21;
    window.advanceTime(850);
    const gas = read();
    window.testPad.axes[0] = 0;
    window.setButton(7, 0);
    window.setButton(6, 1);
    window.advanceTime(500);
    const brake = read();
    window.setButton(6, 0);
    return { a, gas, brake };
  });
  assert.equal(road.gas.input.gas, 0.66);
  assert.ok(road.gas.input.steer > 0);
  assert.ok(road.gas.player.mph > road.a.player.mph);
  assert.ok(road.brake.player.mph < road.gas.player.mph);
  report.checks.triggers = {
    startMph: road.a.player.mph,
    throttleMph: road.gas.player.mph,
    brakeMph: road.brake.player.mph,
  };
  await press(3);
  assert.equal((await state()).camera, "high chase");
  await shot("road");
  await press(3);
  assert.equal((await state()).camera, "hood");
  for (const button of [11, 4]) {
    const camera = await page.evaluate((i) => {
      window.setButton(i, 1);
      window.advanceTime(17);
      const held = JSON.parse(window.render_game_to_text());
      window.advanceTime(34);
      window.setButton(i, 0);
      window.advanceTime(17);
      return [
        held.lookBack,
        JSON.parse(window.render_game_to_text()).lookBack,
        held.camera,
      ];
    }, button);
    assert.deepEqual(camera, [true, false, "hood"]);
    report.checks["rearViewButton" + button] = camera;
  }
  assert.notEqual(road.gas.player.wheelSpin, road.a.player.wheelSpin);
  assert.ok(Math.abs(road.gas.player.wheelAngle) > 0.001);
  await press(9);
  assert.equal((await state()).modal, "pause");
  const frozen = (await state()).time;
  await advance(3200);
  assert.equal((await state()).time, frozen);
  await page.getByRole("button", { name: "Restart feature" }).click();
  assert.equal((await state()).player.damage, 0);
  await press(9);
  await page.getByRole("button", { name: "Return to garage" }).click();
  assert.equal((await state()).mode, "garage");
  await page.locator('[data-track="0"]').click();
  await page.locator('[data-car="0"]').click();
  await page.locator("#start").click();
  await page.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).mode === "race",
  );
  await shot("oval-grid");
  await advance(3200);
  // The player starts in the inside lane. The left wall is clear of the outside row.
  await page.keyboard.down("ArrowUp");
  await page.keyboard.down("ArrowLeft");
  for (let i = 0; i < 36; i++) {
    await advance(170);
    if ((await state()).player.damage > 0.01) break;
  }
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.up("ArrowUp");
  await advance(900);
  const hit = await state();
  assert.ok(
    hit.player.damage > 0.01 &&
      hit.player.maxDent > 0.04 &&
      hit.player.bodyMeshDent > 0.03,
    JSON.stringify(hit),
  );
  await shot("impact");
  report.checks.keyboardImpact = hit;
  for (let i = 0; i < 48 && !(await state()).player.rejoins; i++) {
    await advance(450);
    await press(2);
  }
  assert.ok((await state()).player.rejoins > 0, JSON.stringify(await state()));
  await press(9);
  await page.getByRole("button", { name: "Restart feature" }).click();
  await shot("oval");
  await advance(3500);
  const samplePhase = (await state()).phase;
  const timings = await page.evaluate(async () => {
    const values = [];
    let prev = performance.now();
    for (let i = 0; i < 100; i++) {
      const now = await new Promise(requestAnimationFrame);
      if (i > 9) values.push(now - prev);
      prev = now;
    }
    values.sort((a, b) => a - b);
    const gl = document.querySelector("#game").getContext("webgl2"),
      ext = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      medianFrameMs: values[Math.floor(values.length / 2)],
      p95FrameMs: values[Math.floor(values.length * 0.95)],
      webgl: ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
    };
  });
  report.checks.frameSample = {
    ...timings,
    startingPhase: samplePhase,
    endingPhase: (await state()).phase,
    sampledFrames: 90,
  };
  if (full) {
    // Independent driver: derive commands from the public telemetry and centreline.
    // Exercise the same trigger, steering and timing interfaces that a driver uses.
    for (const t of circuits) {
      if (t.id === "road") {
        await page.locator('[data-track="1"]').click();
        await page.locator('[data-car="1"]').click();
        await press(0);
      }
      const finish = await page.evaluate(
        ({ points, length }) => {
          const p = window.testPad,
            read = () => JSON.parse(window.render_game_to_text()),
            log = [];
          const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
          let previousYaw = null,
            previousS = null,
            stuck = 0;
          for (let i = 0; i < 1750; i++) {
            const st = read();
            if (st.modal === "results") return { state: st, trace: log };
            const c = st.player,
              v = c.mph / 2.23694,
              s = (((c.s + 6 + v * 0.53) % length) + length) % length;
            const target = points[Math.floor((s / length) * points.length)];
            const tx = target.x - target.tz * -1.5,
              tz = target.z + target.tx * -1.5;
            const delta = Math.atan2(tx - c.x, tz - c.z) - c.yaw,
              error = Math.atan2(Math.sin(delta), Math.cos(delta));
            const rate =
              previousYaw === null
                ? 0
                : Math.atan2(
                    Math.sin(c.yaw - previousYaw),
                    Math.cos(c.yaw - previousYaw),
                  ) / 0.2;
            previousYaw = c.yaw;
            const curvature = (2 * Math.sin(error)) / (6 + v * 0.53);
            const lock = clamp(
              Math.atan(
                (2.91 * Math.min(1.55, 19.6 / Math.max(8, v))) / Math.max(3, v),
              ) + 0.052,
              0.065,
              0.54,
            );
            const wanted = clamp(
              -(
                Math.atan(2.91 * curvature) +
                0.1 * (curvature * v - rate) +
                0.09 * error
              ) / lock,
              -1,
              1,
            );
            const travel =
              (-0.48 + Math.sqrt(0.48 ** 2 + 2.08 * Math.abs(wanted))) / 1.04;
            p.axes[0] = Math.sign(wanted) * (0.065 + 0.935 * travel);
            stuck =
              previousS !== null &&
              Math.abs(c.s - previousS) < 0.7 &&
              (st.phase === "green" || c.racingBack)
                ? stuck + 1
                : 0;
            if (stuck > 10) {
              window.pressTestButton(2);
              stuck = 0;
            }
            previousS = c.s;
            const desired =
              Math.min(
                28,
                Math.sqrt(8 / Math.max(0.001, Math.abs(target.bend))),
              ) *
              (1 - 0.26 * c.damage);
            window.setButton(7, clamp((desired - v) * 0.45 + 0.12, 0, 1));
            window.setButton(6, clamp((v - desired) * 0.23, 0, 1));
            if (i % 100 === 0)
              log.push({
                i,
                phase: st.phase,
                s: c.s,
                mph: c.mph,
                damage: c.damage,
              });
            window.advanceTime(200);
          }
          return { state: read(), trace: log };
        },
        { points: t.samples, length: t.length },
      );
      assert.equal(finish.state.modal, "results", JSON.stringify(finish));
      assert.ok(finish.state.player.finish >= 1);
      report.checks[t.id + "ControllerFinish"] = finish;
      await shot(t.id + "-finish");
      await press(13);
      await press(0);
      assert.equal((await state()).mode, "garage");
    }
  }
  report.errors = errors;
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/report.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify(
      {
        checks: Object.keys(report.checks),
        frames: report.checks.frameSample,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
