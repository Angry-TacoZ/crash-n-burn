// Controlled full-field rendering/deformation sample. Times are browser CPU
// submission times, not isolated GPU timings; compare on the same machine.
import fs from 'node:fs';
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch({channel:'chromium'});
try {
  const page = await browser.newPage({viewport:{width:1000,height:700}});
  await page.addInitScript(() => { const raf=requestAnimationFrame; window.requestAnimationFrame=f=>f.name==='frame'?0:raf(f); });
  await page.route('**/src/main.js*', async route=>{const res=await route.fetch(); await route.fulfill({response:res,body:(await res.text())+'\nwindow.graphicsFixture=()=>({view,race});'});});
  await page.goto(url); await page.waitForSelector('#start:enabled'); await page.locator('#start').click();
  const result = await page.evaluate(async () => {
    const {view,race}=window.graphicsFixture();
    const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const percentile=(a,p)=>a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
    const samples={};
    for (const mode of ['normal','collision-heavy']) {
      const frame=[], cpu=[], simulation=[];
      let previous=await new Promise(requestAnimationFrame);
      for(let i=0;i<150;i++) {
        const now=await new Promise(requestAnimationFrame);
        const start=performance.now();
        if(mode==='collision-heavy') for(const c of race.cars) c.cage.hit(1,.6,0,-1,0,8);
        race.step();
        const afterStep=performance.now();
        view.render(1);
        const end=performance.now();
        if(i>=30) {frame.push(now-previous);simulation.push(afterStep-start);cpu.push(end-afterStep);}
        previous=now;
      }
      samples[mode]={frameMedian:percentile(frame,.5),frameP95:percentile(frame,.95),stepMedian:percentile(simulation,.5),stepP95:percentile(simulation,.95),renderCpuMedian:percentile(cpu,.5),renderCpuP95:percentile(cpu,.95)};
    }
    return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),cars:race.cars.length,samples};
  });
  fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
} finally {await browser.close();}
