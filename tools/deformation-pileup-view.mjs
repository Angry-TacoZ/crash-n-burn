// Real Rapier six-car fixture, recorded with the same player-relative camera. Both runs
// use current GLBs; the baseline URL serves the pinned pre-redesign source.
import fs from 'node:fs';
import {chromium} from 'playwright';
const [version='candidate',out='output/pileup-view',url='http://127.0.0.1:5175']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
const context=await browser.newContext({viewport:{width:900,height:540},recordVideo:{dir:out,size:{width:900,height:540}}});
try {
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/__pileup-view',route=>route.fulfill({contentType:'text/html',body:
    '<style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script type="module">'+
    'import {View} from "/src/view.js";import {loadBodies} from "/src/vehicles.js";import {circuits} from "/src/circuits.js";'+
    'import {Race,readyPhysics,neutral} from "/src/race.js";await readyPhysics;const {loadBristol}=await import("/src/scenery.js");'+
    'const view=new View(document.querySelector("canvas"),await loadBodies(),await loadBristol());const race=new Race(circuits[1]);'+
    'const cars=[race.player,...race.cars.filter(c=>c!==race.player).slice(0,5)];for(const c of race.cars)if(!cars.includes(c))c.collider.setEnabled(false);'+
    'race.autoDrive=()=>neutral;cars.forEach((c,i)=>race.place(c,90-i*5.8,0,i?20:0));race.phase="green";view.enter(race);'+
    'window.fixture={view,race,cars,neutral};</script>'}));
  await page.goto(url+'/__pileup-view');await page.waitForFunction(()=>!!window.fixture,null,{timeout:90000});
  await page.evaluate(()=>{
    const {view,race}=window.fixture;
    window.drawPileup=()=>{view.render(1/60);const c=race.player,t=c.surface;
      view.camera.position.set(c.x-t.tx*10+t.tz*8,t.y+6,c.z-t.tz*10-t.tx*8);
      view.camera.lookAt(c.x,t.y+.6,c.z);view.camera.fov=50;view.camera.updateProjectionMatrix();view.renderer.render(view.activeScene,view.camera);};
    window.drawPileup();
  });
  await page.screenshot({path:`${out}/${version}-before.png`});
  for(let i=0;i<120;i++){
    await page.evaluate(()=>{const {race,neutral}=window.fixture;race.step(neutral);race.step(neutral);window.drawPileup();});
    if(i===40||i===80||i===119)await page.screenshot({path:`${out}/${version}-${i}.png`});
    await page.waitForTimeout(25);
  }
  const result=await page.evaluate(()=>{const {race,cars}=window.fixture;return {contacts:race.contacts,cars:cars.map(c=>({damage:c.cage.damage,lostParts:[...c.lostParts]}))};});
  if(errors.length)throw Error(errors.join('\n'));
  fs.writeFileSync(`${out}/${version}.json`,JSON.stringify(result,null,2)+'\n');
  await page.close();
} finally {await context.close();await browser.close();}
