// Exercise the real render/debris path and inspect the exposed door tub.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const [url='http://127.0.0.1:5175',out='output/door-detach']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage({viewport:{width:900,height:540}});
  await page.route('**/__door-view',route=>route.fulfill({contentType:'text/html',body:
    '<style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script type="module">'+
    'import {View} from "/src/view.js";import {loadBodies} from "/src/vehicles.js";import {circuits} from "/src/circuits.js";import {Race,readyPhysics} from "/src/race.js";'+
    'await readyPhysics;const {loadBristol}=await import("/src/scenery.js");window.fixture={view:new View(document.querySelector("canvas"),await loadBodies(),await loadBristol()),Race,circuits};</script>'}));
  await page.goto(url+'/__door-view');
  await page.waitForFunction(()=>!!window.fixture,null,{timeout:90000});
  const results=[];
  for (const [i,name] of ['kestrel','vector','hauler'].entries()) {
    const result=await page.evaluate(async i=>{
      const {view,Race,circuits}=window.fixture;
      view.leave();
      const race=new Race(circuits[0],i);view.enter(race);
      const c=race.player, model=view.models[c.i], door=model.userData.panels.get('doorL');
      const {shedPanel}=await import('/src/panels.js');
      const part=shedPanel(c,'doorL',{x:1,speed:12},race.track);
      c.lostParts.add('doorL');race.debris.push(part);view.render(1);
      const attachedToDebris=door.parent===view.activeScene;
      const containsDecal=door.children.some(child=>child.isMesh&&child.material.transparent);
      // Same fixed turntable view as the intact comparison.
      const show=view.showcar;view.garage.remove(show);view.garage.add(model);
      model.position.set(0,0,0);model.rotation.set(0,0,0);model.visible=true;
      view.camera.fov=33;view.camera.position.set(8,1.65,0);view.camera.lookAt(0,.65,0);
      view.camera.updateProjectionMatrix();view.renderer.render(view.garage,view.camera);
      window.cleanupDoorView=()=>{view.activeScene.add(model);view.garage.add(show);view.leave();race.dispose();};
      return {attachedToDebris,containsDecal};
    },i);
    assert.ok(result.attachedToDebris&&result.containsDecal,`${name}: ${JSON.stringify(result)}`);
    await page.screenshot({path:`${out}/${name}-detached.png`});
    await page.evaluate(()=>window.cleanupDoorView());results.push({name,...result});
  }
  fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2)+'\n');
  console.log(results);
} finally {await browser.close();}
