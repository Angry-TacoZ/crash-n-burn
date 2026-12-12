// Controlled fastener loads isolate mount behavior from the cage dynamics.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs';
const [url='http://127.0.0.1:5175',out='output/mounts']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage({viewport:{width:1000,height:700}});
  await page.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=f=>f.name==='frame'?0:raf(f);});
  await page.route('**/src/main.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:(await response.text())+'\nwindow.mountFixture=()=>view;'});
  });
  await page.goto(url);
  await page.waitForSelector('#start:enabled');
  const results=await page.evaluate(async()=>{
    const {Race,readyPhysics}=await import('/src/race.js');
    const {circuits}=await import('/src/circuits.js');
    const {chassisPose}=await import('/src/ground.js');
    const {stressPart,shedPanel,panelSpecs}=await import('/src/panels.js');
    await readyPhysics;
    const view=window.mountFixture(),results=[];
    for(let i=0;i<3;i++){
      view.selectModel(i);
      const race=new Race(circuits[0],i),c=race.player,model=view.showcar;
      c.roll=.1;c.pitch=-.04;
      const pose=chassisPose(race.track,c);
      model.position.set(c.x,pose.y,c.z);model.quaternion.copy(pose.rotation);
      c.cage.hit(1,.5,1.6,-.7,-.7,16);
      for(let tick=0;tick<90;tick++)c.cage.step(1/60);
      model.userData.updateDamage(c.cage);
      for(const key of ['hood','nose','tail','doorL','doorR']){
        const panel=model.userData.panels.get(key),start=panel.position.clone();
        const load=panelSpecs[key].strength;
        const angles=[];
        for(let n=1;n<=6;n++){
          const failed=stressPart(c,key,.84*load);
          if(failed!==(n===6))throw Error(key+' fatigue threshold');
          if(failed)break;
          model.userData.updatePanelMounts(c);
          angles.push(2*Math.acos(panel.quaternion.w));
        }
        const p=panel.getWorldPosition(start.clone()),q=panel.getWorldQuaternion(panel.quaternion.clone());
        const movement=panel.position.clone().sub(start);
        const outward=key.startsWith('door')?movement.x*Math.sign(start.x):key==='hood'?movement.y:movement.z*Math.sign(start.z);
        c.lostParts.add(key);
        const part=shedPanel(c,key,{x:1,speed:10},race.track);
        race.debris.push(part);race.prepareDebris();
        const body=part.body.rotation();
        const error=p.distanceTo(part.body.translation());
        const rotationError=q.angleTo(q.clone().set(body.x,body.y,body.z,body.w).normalize());
        const vertices=part.collider.shape.vertices, rendered=panel.children[0].geometry.attributes.position.array;
        let hullError=0;
        for(let j=0;j<vertices.length;j+=3){
          let best=Infinity;
          for(let k=0;k<rendered.length;k+=3)
            best=Math.min(best,Math.hypot(vertices[j]-rendered[k],vertices[j+1]-rendered[k+1],vertices[j+2]-rendered[k+2]));
          hullError=Math.max(hullError,best);
        }
        results.push({model:c.spec.key,key,angles,outward,error,rotationError,hullError,points:vertices.length/3});
      }
      race.dispose();
    }
    return results;
  });
  for(const r of results){
    assert.ok(r.angles[0]===0 && r.angles.slice(1).every((v,i)=>v>r.angles[i]));
    assert.ok(r.points>0&&r.hullError<.004&&r.outward>.025&&r.error<.0001&&r.rotationError<.00001,JSON.stringify(r));
  }
  for(const hits of [0,3,5]){
    await page.evaluate(async hits=>{
      const view=window.mountFixture();view.selectModel(0);
      const {stressPart,panelSpecs}=await import('/src/panels.js');
      const car={panelLoad:{}};
      for(let n=0;n<hits;n++)for(const key of ['doorL','hood','nose'])stressPart(car,key,.84*panelSpecs[key].strength);
      view.showcar.userData.updatePanelMounts(car);view.render();
      view.camera.position.set(5,2.45,4);view.camera.lookAt(0,.65,0);
      view.camera.fov=31;view.camera.updateProjectionMatrix();view.renderer.render(view.garage,view.camera);
    },hits);
    await page.locator('canvas').screenshot({path:out+'/hits-'+hits+'.png'});
  }
  fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2)+'\n');
  console.log(results.length+' mount and Rapier release poses passed');
} finally {await browser.close();}
