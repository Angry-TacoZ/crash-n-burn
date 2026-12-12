// Compare deformed rendered hood vertices with the points passed to Rapier's
// detached convex hull, after the actual shedPanel snapshot has been taken.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {hoodCompression,hoodFold,rearDeckCompression,rearDeckFold,fenderLoads,fenderFlare} from '../src/panel-deformation.js';
import {Cage} from '../src/softbody.js';
import {panelSpecs} from '../src/panels.js';
const center=panelSpecs.hood.center[2],half=panelSpecs.hood.half[2];
assert.equal(hoodFold(center,0),0);
assert.equal(hoodFold(center-half,.32),0);
assert.equal(hoodFold(center+half,.32),0);
assert.ok(hoodFold(center,.32)>.15 && hoodFold(center,.32)<.20);
const translated=new Float32Array(90);
for(let i=2;i<translated.length;i+=3)translated[i]=-.4;
assert.ok(hoodCompression(translated)<1e-6,'rigid translation must not crease the hood');
assert.equal(rearDeckCompression(translated),0,'rigid translation must not crease the rear deck');
assert.deepEqual(fenderLoads(translated),[0,0,0,0],'uniform translation must not flare an arch');
for (const [hit, x, z, index] of [
  [[1,.48,1.6,-.7,-.7,16], .98, 1.43, 3],
  [[-1,.48,-1.6,.7,.7,16], -.98, -1.48, 0],
]) {
  // The game numbers its wheel groups in model-space side order.
  const cage=new Cage();
  cage.hit(...hit);
  for(let tick=0;tick<90;tick++) cage.step(1/60);
  const loads=fenderLoads(cage.offset);
  assert.ok(loads[index]>.025,'crushed corner must load its arch');
  assert.ok(Math.sign(x)*fenderFlare(x,.73,z,loads)>.025);
  assert.ok(Math.abs(fenderFlare(-x,.73,z,loads))<.005);
  assert.equal(fenderFlare(x,.73,0,loads),0,'door center must stay outside the arch flare');
}
const rear = panelSpecs.tail;
assert.equal(rearDeckFold(0.4,rear.center[2],0.3),0,'lower fascia must not lift');
assert.ok(rearDeckFold(0.9,rear.center[2],0.3)>0.2,'rear deck must lift under compression');
const url=process.argv[2]||'http://127.0.0.1:5175';
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage();
  await page.route('**/__hood-check',route=>route.fulfill({contentType:'text/html',body:'<script type="module">'+
    'import {loadBodies,makeVehicle} from "/src/vehicles.js";import {carspecs,circuits} from "/src/circuits.js";'+
    'import {Race,readyPhysics} from "/src/race.js";import {shedPanel} from "/src/panels.js";'+
    'await readyPhysics;window.fixture={bodies:await loadBodies(),makeVehicle,carspecs,circuits,Race,shedPanel};</script>'}));
  await page.goto(url+'/__hood-check');await page.waitForFunction(()=>!!window.fixture);
  const result=await page.evaluate(async ()=>{
    const {bodies,makeVehicle,carspecs,circuits,Race,shedPanel}=window.fixture;
    const {hoodCompression,rearDeckCompression}=await import('/src/panel-deformation.js');
    return carspecs.flatMap((spec,i)=>['hood','tail'].map(key=>{
      const race=new Race(circuits[0],i),car=race.player,model=makeVehicle(bodies,spec,spec.color,spec.number,spec.accent);
      const front=key==='hood';
      car.cage.hit(0,.5,front?2.2:-2.2,0,front?-1:1,12);
      for(let n=0;n<90;n++)car.cage.step(1/60);
      const part=shedPanel(car,key,{x:0,speed:12},race.track);
      car.lostParts.add(key);race.debris.push(part);race.prepareDebris();
      model.userData.updateDamage(car.cage,car.releasedOffsets);
      const pos=model.getObjectByName(key).children[0].geometry.attributes.position.array;
      const hull=part.collider.shape.vertices;
      let worst=0;
      for(let j=0;j<hull.length;j+=3){let nearest=Infinity;for(let k=0;k<pos.length;k+=3){
        const d=(hull[j]-pos[k])**2+(hull[j+1]-pos[k+1])**2+(hull[j+2]-pos[k+2])**2;
        if(d<nearest)nearest=d;
      }worst=Math.max(worst,Math.sqrt(nearest));}
      const count=hull.length/3;
      model.userData.dispose();race.dispose();
      return {name:spec.key,key,points:count,maxError:worst,
        compression:(front?hoodCompression:rearDeckCompression)(car.cage.offset)};
    }));
  });
  for(const r of result)assert.ok(r.points>0&&r.compression>0.05&&r.maxError<.004,JSON.stringify(r));
  console.log(JSON.stringify(result,null,2));
} finally {await browser.close();}
