import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
const out = process.argv[2] || "output/stress-view";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 540 } });
  await page.addInitScript(() => {
    const raf = requestAnimationFrame;
    window.requestAnimationFrame = (f) => (f.name === "frame" ? 0 : raf(f));
  });
  await page.route("**/src/main.js*", async (route) => {
    const res = await route.fetch();
    await route.fulfill({
      response: res,
      body: (await res.text()) + "\nwindow.fixture=()=>({race,view,hud});",
    });
  });
  await page.goto(process.argv[3] || "http://127.0.0.1:4317");
  await page.waitForSelector("#start:enabled");
  await page.locator("#start").click();
  await page.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).mode === "race",
  );
  const result = await page.evaluate(async () => {
    const { race, view } = window.fixture(),
      c = race.player;
    while (race.phase === "rolling") race.step();
    const s = 235,
      p = race.track.sample(s);
    race.place(c, s, 0, 24);
    const previous = view.smoke.emitted;
    view.render(0.016);
    const yaw = c.yaw + 1.13;
    c.yaw = yaw;
    c.body.setRotation(
      { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      true,
    );
    c.body.setLinvel({ x: 32 * p.tx, y: 0, z: 32 * p.tz }, true);
    for (let i = 0; i < 40; i++) {
      race.step();
      view.render(1 / 60);
    }
    window.fixture().hud();
    const loc = race.track.sample(c.s);
    view.camera.position.set(
      c.x - 8 * loc.tx + 5 * loc.tz,
      c.surface.y + 3.8,
      c.z - 8 * loc.tz - 5 * loc.tx,
    );
    view.camera.lookAt(c.x, c.surface.y + 0.6, c.z);
    view.camera.updateProjectionMatrix();
    view.renderer.render(view.activeScene, view.camera);
    return {
      emitted: view.smoke.emitted - previous,
      wear: c.tires.map((t) => t.wear),
      skid: c.tires.map((t) => t.skid),
    };
  });
  assert.ok(result.emitted > 0);
  await page.screenshot({ path: out + "/smoke.png" });
  await page.evaluate(() => {
    const { view } = window.fixture();
    view.smoke.visible = false;
    view.renderer.render(view.activeScene, view.camera);
  });
  await page.screenshot({ path: out + "/no-smoke.png" });
  const cut = await page.evaluate(async () => {
    const { race, view, hud } = window.fixture(),
      c = race.player;
    const { shedPanel } = await import("/src/panels.js");
    race.place(c, 40, 0, 18);
    const d = race.cars[1];
    const part = shedPanel(d, "hood", { x: 0, speed: 10 }, race.track);
    d.lostParts.add("hood");
    part.age = 2;
    part.settled = true;
    const x = c.x + Math.cos(c.yaw) * 0.94 + Math.sin(c.yaw) * 3.7;
    const z = c.z - Math.sin(c.yaw) * 0.94 + Math.cos(c.yaw) * 3.7;
    const loc = race.track.project(x, z, c.s);
    part.position.set(x, race.track.sample(loc.s, loc.d).y + 0.09, z);
    part.velocity.set(0, 0, 0);
    part.orient.identity();
    race.debris.push(part);
    // Pin the random draw to exercise the puncture branch on the real race loop.
    race.debrisRandom = () => 0;
    for (let i = 0; i < 28; i++) race.step();
    hud();
    view.render(1 / 60);
    const warning = document.querySelector("#tire-status").textContent;
    for (let i = 0; i < 300; i++) race.step();
    hud();
    view.render(1 / 60);
    return {
      warning,
      later: document.querySelector("#tire-status").textContent,
      cut: c.tires.some((t) => t.cut),
    };
  });
  assert.ok(
    cut.cut && cut.warning.includes("CUT") && cut.later.includes("FLAT"),
    JSON.stringify(cut),
  );
  const railBend = await page.evaluate(() => {
    const { race, view } = window.fixture(),
      c = race.player;
    const model = view.models[c.i];
    const rail =
      model.getObjectByName("chassis").children[0].geometry.attributes.position;
    const original = rail.array.slice();
    const s = 65,
      track = race.track,
      p = track.sample(s);
    race.place(c, s, track.wallOffset(s, 1) - 3.92, 0);
    const yaw = Math.atan2(-p.tz, p.tx);
    c.yaw = yaw;
    c.body.setRotation(
      { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      true,
    );
    c.body.setLinvel({ x: -p.tz * 32, y: 0, z: p.tx * 32 }, true);
    for (let i = 0; i < 90; i++) race.step();
    view.render(1 / 60);
    return rail.array.reduce(
      (m, v, i) => Math.max(m, Math.abs(v - original[i])),
      0,
    );
  });
  assert.ok(railBend > 0.04);
  fs.writeFileSync(
    out + "/inspection.json",
    JSON.stringify({ spin: result, cut, railBend }, null, 2),
  );
  console.log({ cut, railBend, smokeParticles: result.emitted });
} finally {
  await browser.close();
}
