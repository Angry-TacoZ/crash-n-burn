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
      const decalsShareSkin=['doorL','doorR'].every(key=>{
        const panel=model.userData.panels.get(key);
        const decal=panel.getObjectByName('door-skin-decal');
        return decal?.geometry.attributes.position===panel.children[0].geometry.attributes.position &&
          decal.geometry.drawRange.count>6;
      });
      c.scuffs=[{x:1,z:0,side:true,width:.6,strength:.7,missing:new Set()}];
      c.cage.hit(1,.48,1.6,-.7,-.7,16);
      for(let tick=0;tick<90;tick++) c.cage.step(1/60);
      view.render(1);
      const {shedPanel}=await import('/src/panels.js');
      const part=shedPanel(c,'doorL',{x:1,speed:12},race.track);
      c.lostParts.add('doorL');race.debris.push(part);view.render(1);
      const attachedToDebris=door.parent===view.activeScene;
      const decal=door.getObjectByName('door-skin-decal');
      const rub=door.getObjectByName('paint-rub');
      const carriesRub=rub?.geometry.attributes.position===door.children[0].geometry.attributes.position;
      const containsDecal=decal?.geometry.attributes.position===door.children[0].geometry.attributes.position;
      // Same fixed turntable view as the intact comparison.
      const show=view.showcar;view.garage.remove(show);view.garage.add(model);
      model.position.set(0,0,0);model.rotation.set(0,0,0);model.visible=true;
      view.camera.fov=33;view.camera.position.set(8,1.65,0);view.camera.lookAt(0,.65,0);
      view.camera.updateProjectionMatrix();view.renderer.render(view.garage,view.camera);
      window.cleanupDoorView=()=>{view.activeScene.add(model);view.garage.add(show);view.leave();race.dispose();};
      return {attachedToDebris,containsDecal,decalsShareSkin,carriesRub};
    },i);
    assert.ok(result.carriesRub&&result.attachedToDebris&&result.containsDecal&&result.decalsShareSkin,`${name}: ${JSON.stringify(result)}`);
    await page.screenshot({path:`${out}/${name}-detached.png`});
    await page.evaluate(()=>window.cleanupDoorView());results.push({name,...result});
  }
  fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2)+'\n');
  console.log(results);
} finally {await browser.close();}
