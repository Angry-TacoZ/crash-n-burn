// Optional local compatibility check. The supplied assets are not part of PR 1.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const [asset,hulls,url='http://127.0.0.1:5175']=process.argv.slice(2);
if(!asset||!hulls)throw Error('Usage: node tools/imported-asset-check.mjs <local-kestrel.glb> <local-debris-panels.json> [url]');
const glb=fs.readFileSync(asset),json=JSON.stringify(JSON.parse(fs.readFileSync(hulls,'utf8')));
fs.mkdirSync('output/imported-compat',{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage({viewport:{width:1000,height:700}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/cars/kestrel.glb',route=>route.fulfill({status:200,contentType:'model/gltf-binary',body:glb}));
  await page.route('**/src/debris-panels.json*',route=>route.fulfill({status:200,contentType:'text/javascript',body:`export default ${json}`}));
  await page.route('**/src/main.js*',async route=>{const res=await route.fetch();await route.fulfill({response:res,body:(await res.text())+'\nwindow.fixture=()=>({view,race});'});});
  await page.goto(url);await page.waitForSelector('#start:enabled');
  await page.locator('canvas').screenshot({path:'output/imported-compat/garage.png'});
  await page.locator('#start').click();
  const result=await page.evaluate(async ()=>{
    const {view,race}=window.fixture(),car=race.player,model=view.models[car.i];
    let cabinWidth=Infinity;
    const pos=model.getObjectByName('body').children[0].geometry.attributes.position;
    const roof=[];
    for(let i=0;i<pos.count;i++)if(pos.getY(i)>1.15&&Math.abs(pos.getZ(i))<1)roof.push(i);
    const width=()=>{const x=roof.map(i=>pos.getX(i));return Math.max(...x)-Math.min(...x);};
    const initial=width();
    for(let hit=0;hit<6;hit++){
      car.cage.hit(1.02,.48,0,-1,0,13);
      for(let i=0;i<90;i++)car.cage.step(1/60);
      model.userData.updateDamage(car.cage);
      cabinWidth=Math.min(cabinWidth,width());
    }
    car.cage.hit(0,.5,2.2,0,-1,12);for(let i=0;i<90;i++)car.cage.step(1/60);
    const {shedPanel}=await import('/src/panels.js');
    const part=shedPanel(car,'hood',{x:0,speed:12},race.track);
    car.lostParts.add('hood');race.debris.push(part);race.prepareDebris();view.render(1);
    return {initial,cabinWidth,roofVertices:roof.length,panels:model.userData.panels.size,wheels:model.userData.wheels.length,
      dent:model.userData.measureDent(),hoodOnDebris:model.userData.panels.get('hood').parent===view.activeScene,
      colliderVertices:part.collider.shape.vertices.length};
  });
  assert.ok(result.roofVertices>0&&result.initial>1&&result.cabinWidth>result.initial*.8&&result.panels===13&&result.wheels===4&&result.dent>.05&&result.hoodOnDebris&&result.colliderVertices>0,JSON.stringify(result));
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'output/imported-compat/damage.png'});
  console.log(JSON.stringify(result,null,2));
} finally {await browser.close();}
