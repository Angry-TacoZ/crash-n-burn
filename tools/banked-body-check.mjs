import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
const out = process.argv[2] || "output/banked-body";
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
      body: (await res.text()) + "\nwindow.fixture=()=>({race,view});",
    });
  });
  await page.goto(process.argv[3] || "http://127.0.0.1:4317");
  await page.waitForSelector("#start:enabled");
  await page.locator("#start").click();
  await page.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).mode === "race",
  );
  const startup = await page.evaluate(() => {
    const { race, view } = window.fixture();
    view.render(1, true);
    return view.models.map((m, i) => ({
      i,
      panels: m.userData.panels.size,
      attached: [...m.userData.panels].every(
        ([key, p]) =>
          p.parent ===
          (key.startsWith("tire") ? m.userData.wheels[Number(key.at(-1))] : m),
      ),
      wheels: m.userData.wheels.length,
      damage: race.cars[i].cage.damage,
    }));
  });
  assert.equal(startup.length, 43);
  assert.ok(
    startup.every(
      (c) => c.attached && c.panels === 13 && c.wheels === 4 && c.damage === 0,
    ),
  );
  const cases = [];
  for (const degrees of [0, 90, 180, 270])
    for (const legacy of [true, false]) {
      const result = await page.evaluate(
        async ({ degrees, legacy }) => {
          const { race, view } = window.fixture(),
            t = race.track,
            c = race.player;
          const { Vector3, Raycaster } = await import(
            "/node_modules/three/build/three.module.js"
          );
          const station = t.samples.findIndex((p) => p.bank > 0.42) * t.step;
          race.place(c, station, 0, 0);
          c.yaw += (degrees * Math.PI) / 180;
          c.roll = 0.08;
          c.pitch = -0.05;
          view.render(1);
          const m = view.models[c.i],
            p = c.surface;
          if (legacy) {
            m.position.y = p.y + 0.075;
            m.rotation.set(
              -Math.atan(p.grade) - c.pitch,
              c.yaw,
              -p.bank + c.roll,
              "YXZ",
            );
          }
          m.updateMatrixWorld(true);
          const road = [];
          view.bristolVenue.traverse((o) => {
            if (o.isMesh && o.material.name === "Road-Concrete") road.push(o);
          });
          const lowest = new Map(),
            v = new Vector3();
          m.traverse((o) => {
            if (!o.isMesh) return;
            const a = o.geometry.attributes.position;
            for (let i = 0; i < a.count; i++) {
              v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
              const k = Math.round(v.x * 2) + "," + Math.round(v.z * 2);
              if (!lowest.has(k) || v.y < lowest.get(k).y)
                lowest.set(k, v.clone());
            }
          });
          const gaps = [];
          for (const q of lowest.values()) {
            const ray = new Raycaster(
              new Vector3(q.x, 30, q.z),
              new Vector3(0, -1, 0),
            );
            const h = ray.intersectObjects(road, false)[0];
            if (h) gaps.push(q.y - h.point.y);
          }
          view.camera.position.set(
            c.x - p.tx * 6 + p.tz * 3,
            p.y + 2.7,
            c.z - p.tz * 6 - p.tx * 3,
          );
          view.camera.lookAt(c.x, p.y + 0.65, c.z);
          view.camera.updateProjectionMatrix();
          view.renderer.render(view.activeScene, view.camera);
          return {
            degrees,
            legacy,
            samples: gaps.length,
            min: Math.min(...gaps),
          };
        },
        { degrees, legacy },
      );
      cases.push(result);
      if (degrees === 90)
        await page.screenshot({
          path: out + "/" + (legacy ? "before" : "after") + ".png",
        });
    }
  fs.writeFileSync(
    out + "/inspection.json",
    JSON.stringify({ startup, cases }, null, 2),
  );
  console.table(cases);
  assert.ok(
    cases
      .filter((c) => !c.legacy)
      .every((c) => c.samples > 10 && c.min > -0.015),
  );
} finally {
  await browser.close();
}
