// Capture identical garage views with historical or working-tree GLB assets.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';

const [revision = 'working', out = 'output/car-graphics', url = 'http://127.0.0.1:5175'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => {
    const raf = requestAnimationFrame;
    window.requestAnimationFrame = (f) => (f.name === 'frame' ? 0 : raf(f));
  });
  await page.route('**/src/main.js*', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + '\nwindow.graphicsFixture=()=>view;' });
  });
  if (revision !== 'working') await page.route('**/cars/*.glb', async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    const body = revision === 'tire24'
      ? fs.readFileSync(`output/tire24/public/cars/${name}`)
      : execFileSync('git', ['show', `${revision}:public/cars/${name}`], { maxBuffer: 10_000_000 });
    await route.fulfill({ status: 200, contentType: 'model/gltf-binary', body });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.waitForSelector('#start:enabled');
  await page.addStyleTag({content: '.vehicle-title, .stage-number, .stage-foot { visibility: hidden !important; }'});
  const angles = {
    front: [[5, 2.55, 6], [0, .63, 0], 33],
    rear: [[5, 2.55, -6], [0, .63, 0], 33],
    side: [[8, 1.65, 0], [0, .65, 0], 33],
    wheel: [[3.2, 1.15, 3.4], [1, .36, 1.43], 27],
  };
  for (const [i, car] of ['kestrel', 'vector', 'hauler'].entries()) {
    for (const [label, [position, target, fov]] of Object.entries(angles)) {
      await page.evaluate(({i,position,target,fov}) => {
        const v = window.graphicsFixture();
        v.selectModel(i); v.render();
        v.camera.position.set(...position); v.camera.lookAt(...target);
        v.camera.fov=fov; v.camera.updateProjectionMatrix();
        v.renderer.render(v.garage,v.camera);
      }, {i,position,target,fov});
      await page.locator('canvas').screenshot({ path: `${out}/${car}-${label}.png` });
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally { await browser.close(); }
