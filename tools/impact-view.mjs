import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:4317";
const out = process.argv[3] || "output/impact-view";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage({ viewport: { width: 840, height: 470 } });
  await page.route("**/__impact-view", (route) =>
    route.fulfill({
      contentType: "text/html",
      body:
        "<style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script type=module>" +
        'import { View } from "/src/view.js";import { loadBodies } from "/src/vehicles.js";import { circuits } from "/src/circuits.js";import { Race,readyPhysics } from "/src/race.js";' +
        'await readyPhysics;const {loadBristol}=await import("/src/scenery.js");const view=new View(document.querySelector("canvas"),await loadBodies(),await loadBristol());const race=new Race(circuits[0]);view.enter(race);window.fixture={race,view};</script>',
    }),
  );
  await page.goto(url + "/__impact-view");
  await page.waitForFunction(() => !!window.fixture, null, { timeout: 90000 });
  const geometry = await page.evaluate(async () => {
    const { Raycaster, Vector3 } = await import(
      "/node_modules/three/build/three.module.js"
    );
    const { race, view } = window.fixture;
    const road = [];
    view.bristolVenue.traverse((o) => {
      if (o.isMesh && o.material.name === "Road-Concrete") road.push(o);
    });
    view.bristolVenue.updateMatrixWorld(true);
    const errors = [];
    for (let i = 0; i < 44; i++)
      for (const lane of [-3.25, 0.23, 3.45]) {
        const p = race.track.sample(
          (race.track.length * (i + 0.37)) / 44,
          lane,
        );
        const hit = new Raycaster(
          new Vector3(p.x, 30, p.z),
          new Vector3(0, -1, 0),
        ).intersectObjects(road, false)[0];
        errors.push(hit ? Math.abs(hit.point.y - p.y) : null);
      }
    const rigs = view.models.map((car) => car.userData.wheels.length);
    return {
      samples: errors.length,
      misses: errors.filter((e) => e === null).length,
      maxError: Math.max(...errors),
      rigs,
    };
  });
  assert.equal(geometry.misses, 0);
  assert.ok(geometry.maxError < 0.13, JSON.stringify(geometry));
  assert.ok(geometry.rigs.every((n) => n === 4));
  const speed = Number(process.argv[4] || 22);
  const state = await page.evaluate((speed) => {
    const { race, view } = window.fixture,
      c = race.player;
    while (race.phase === "rolling") race.step();
    race.place(c, 65, race.track.wallOffset(65, 1) - 3.92, 0);
    const p = race.track.sample(65),
      yaw = Math.atan2(-p.tz, p.tx);
    c.yaw = yaw;
    c.body.setRotation(
      { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      true,
    );
    c.body.setLinvel({ x: -p.tz * speed, y: 0, z: p.tx * speed }, true);
    window.pose = () => {
      view.render(1);
      // Examine the same race mesh from the same front-quarter pose on the garage turntable.
      const obj = view.models[c.i],
        show = view.showcar;
      view.garage.remove(show);
      view.garage.add(obj);
      obj.position.set(0, 0, 0);
      obj.rotation.set(0, 0, 0);
      obj.visible = true;
      view.camera.fov = 33;
      view.camera.position.set(4.8, 2.45, 5.25);
      view.camera.lookAt(0, 0.68, 0);
      view.camera.updateProjectionMatrix();
      view.renderer.render(view.garage, view.camera);
      view.activeScene.add(obj);
      view.garage.add(show);
    };
    window.pose();
    return { s: c.s, d: c.d, speed };
  }, speed);
  await page.screenshot({ path: out + "/before.png" });
  const after = await page.evaluate(() => {
    const { race, view } = window.fixture;
    for (let i = 0; i < 74; i++) {
      race.step();
      if (i % 4 === 0) view.render(4 / 60);
    }
    window.pose();
    return {
      damage: race.player.cage.damage,
      meshDent: view.models[race.player.i].userData.measureDent(),
      lostParts: [...(race.player.lostParts || [])],
      phase: race.phase,
    };
  });
  await page.screenshot({ path: out + "/after.png" });
  await page.evaluate(() => {
    const { race, view } = window.fixture;
    view.cameraReady = false;
    view.render(1);
    const c = race.player,
      t = race.track.sample(c.s);
    view.camera.position.set(
      c.x - t.tx * 8 + t.tz * 2,
      c.surface.y + 4,
      c.z - t.tz * 8 - t.tx * 2,
    );
    view.camera.lookAt(c.x, c.surface.y + 0.4, c.z);
    view.camera.fov = 55;
    view.camera.updateProjectionMatrix();
    view.renderer.render(view.activeScene, view.camera);
  });
  await page.screenshot({ path: out + "/scene.png" });
  fs.writeFileSync(
    out + "/inspection.json",
    JSON.stringify({ geometry, state, after }, null, 2) + "\n",
  );
  console.log(JSON.stringify({ geometry, state, after }));
} finally {
  await browser.close();
}
