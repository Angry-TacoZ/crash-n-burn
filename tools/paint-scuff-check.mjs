import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const [url='http://127.0.0.1:5175',out='output/scuffs']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage({viewport:{width:1000,height:700}});
  await page.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=f=>f.name==='frame'?0:raf(f);});
  await page.route('**/src/main.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:(await response.text())+'\nwindow.scuffFixture=()=>view;'});
  });
  await page.goto(url);
  await page.waitForSelector('#start:enabled');
  const results=[];
  for(const i of [0,1,2])for(const speed of [.2,.55,1.25,5]){
    const result=await page.evaluate(async({i,speed})=>{
      const {Race,readyPhysics}=await import('/src/race.js');
      const {circuits}=await import('/src/circuits.js');
      await readyPhysics;
      const race=new Race(circuits[1],i),c=race.player,b=race.cars[0];
      for(const other of race.cars)if(other!==c&&other!==b)other.collider.setEnabled(false);
      race.place(c,71,0,0);race.place(b,71,-2.066,0);
      const p=c.surface;
      const slide=speed===.55?6:0;
      b.body.setLinvel({x:-p.tz*speed+p.tx*slide,y:0,z:p.tx*speed+p.tz*slide},true);
      for(let n=0;n<8;n++){
        for(const car of [b,c]){
          car.incoming=car.body.linvel();car.incomingYaw=car.body.angvel().y;
        }
        race.stepContacts();c.cage.step(1/60);
      }
      const view=window.scuffFixture();view.selectModel(i);
      const model=view.showcar;
      model.userData.updateDamage(c.cage);
      if(c.scuffs)for(let n=0;n<3;n++)model.userData.updateScuffs(c.scuffs);
      const door=model.userData.panels.get('doorL');
      const rub=door.getObjectByName('paint-rub');
      const opposite=model.userData.panels.get('doorR').getObjectByName('paint-rub');
      const patches=model.getObjectsByProperty('name','paint-rub').length;
      view.render();
      view.camera.position.set(5.4,1.1,0);view.camera.lookAt(0,.68,0);
      view.camera.fov=31;view.camera.updateProjectionMatrix();view.renderer.render(view.garage,view.camera);
      race.dispose();
      return {name:c.spec.key,speed,slide,contacts:race.contacts,damage:c.cage.damage,dent:model.userData.measureDent(),
        marks:c.scuffs?.length??0,patches,opposite:!!opposite,
        followsDoor:!!rub&&rub.geometry.attributes.position===door.children[0].geometry.attributes.position};
    },{i,speed});
    results.push(result);
    await page.locator('canvas').screenshot({path:out+'/'+result.name+'-'+speed+'.png'});
    console.log(JSON.stringify(result));
    assert.equal(result.patches,result.marks);
    if(result.slide)assert.ok(result.marks>=1 && result.marks<=6);
    else assert.equal(result.marks,speed===.2?0:1);
    if(speed<.7)assert.equal(result.contacts,0);
    assert.equal(result.opposite,false);
    assert.equal(result.followsDoor,speed>.2);
    assert.equal(result.damage>0,speed>2);
    assert.equal(result.dent>0,speed>2);
  }
  fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2)+'\n');
} finally {await browser.close();}
