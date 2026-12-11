// Paired full-field CPU and frame timings, using the revision's own source and GLBs.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const [url='http://127.0.0.1:5175',out='output/field-performance.json']=process.argv.slice(2);
execFileSync(process.execPath,['tools/deformation-base-race-source.mjs']);
const git=(...args)=>execFileSync('git',args,{maxBuffer:10000000});
const browser=await chromium.launch({channel:'chromium'});
const results=[];
try{
  for(const baseline of [true,false]){
    const rev=git('rev-parse',baseline?'9d8a9ba':'HEAD').toString().trim();
    const prefix=baseline?'/output/deformation-base/src':'/src';
    const page=await browser.newPage({viewport:{width:1000,height:700}});
    page.on('pageerror',e=>console.error(e));
    if(baseline)await page.route('**/cars/*.glb',route=>{
      const file=new URL(route.request().url()).pathname;
      return route.fulfill({contentType:'model/gltf-binary',body:git('show',rev+':public'+file)});
    });
    await page.route('**/__field',route=>route.fulfill({contentType:'text/html',body:
      '<style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script type="module">'+
      'import {View} from "'+prefix+'/view.js";import {loadBodies} from "'+prefix+'/vehicles.js";'+
      'import {circuits} from "'+prefix+'/circuits.js";import {Race,neutral,readyPhysics} from "'+prefix+'/race.js";'+
      'await readyPhysics;window.fixture={view:new View(document.querySelector("canvas"),await loadBodies()),Race,circuits,neutral};</script>'}));
    await page.goto(url+'/__field');await page.waitForFunction(()=>window.fixture!==undefined);
    for(const mode of ['race','pileup','repeated']){
      const sample=await page.evaluate(async mode=>{
        const {view,Race,circuits,neutral}=window.fixture;
        const race=new Race(circuits[1],0,{allAI:true,seed:19});
        race.phase='green';
        if(mode==='pileup'){
          race.autoDrive=()=>neutral;
          const line=[race.player,...race.cars.filter(c=>c!==race.player)];
          line.forEach((car,i)=>race.place(car,100-Math.floor(i/2)*5.8,i%2?1.65:-1.65,i<2?0:20));
        }
        view.enter(race);
        const times=[],gl=view.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
        const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
        for(let i=0;i<25;i++){view.render();await new Promise(requestAnimationFrame);}
        let prior=await new Promise(requestAnimationFrame);
        for(let i=0;i<180;i++){
          const start=performance.now();
          if(mode==='repeated')for(const car of race.cars)car.cage.hit(1,.56,0,-1,0,14);
          race.step();
          const step=performance.now();view.render(1/60);
          const end=performance.now(),now=await new Promise(requestAnimationFrame);
          times.push([now-prior,step-start,end-step]);prior=now;
        }
        const metrics={};
        for(const [j,key] of ['frame','step','renderCpu'].entries()){
          const a=times.map(t=>t[j]).sort((a,b)=>a-b);
          metrics[key]=[a[89],a[170]].map(v=>+v.toFixed(3));
        }
        const result={renderer,mode,cars:race.cars.length,contacts:race.contacts,
          damaged:race.cars.filter(c=>c.cage.damage>0).length,parts:race.cars.reduce((n,c)=>n+c.lostParts.size,0),
          marks:race.cars.reduce((n,c)=>n+(c.scuffs?.length??0),0),metrics,times};
        view.leave();race.dispose();return result;
      },mode);
      assert.equal(sample.cars,43);
      if(mode==='pileup')assert.ok(sample.damaged>=6&&sample.parts>0);
      if(mode==='repeated')assert.equal(sample.damaged,43);
      console.log(rev,mode,sample.metrics,sample.damaged,sample.parts,sample.marks);
      results.push({rev,...sample});
      fs.writeFileSync(out,JSON.stringify(results)+'\n');
    }
    await page.close();
  }
}finally{await browser.close();}
