// Paired cage-only turntable views. The baseline swaps only softbody.js;
// geometry, camera, lights and input sequence remain identical.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const [version='candidate',out='output/deformation-visual',url='http://127.0.0.1:5175']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium'});
const context=await browser.newContext({viewport:{width:1000,height:700},recordVideo:{dir:out,size:{width:1000,height:700}}});
try {
  const page=await context.newPage();
  await page.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=f=>f.name==='frame'?0:raf(f);});
  await page.route('**/src/main.js*',async route=>{const res=await route.fetch();await route.fulfill({response:res,body:(await res.text())+'\nwindow.fixture=()=>view;'});});
  if(version==='baseline') {
    const source=execFileSync('git',['show','9d8a9ba:src/softbody.js'],{encoding:'utf8'});
    await page.route('**/src/softbody.js*',route=>route.fulfill({status:200,contentType:'text/javascript',body:source}));
  }
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForSelector('#start:enabled');
  await page.addStyleTag({content:'.vehicle-title,.stage-number,.stage-foot{visibility:hidden!important}'});
  const scenarios=[
    {name:'side',hit:[1.02,.48,0,-1,0,13],count:4},
    {name:'side-extreme',hit:[1.02,.48,0,-1,0,35],count:8},
    {name:'front',hit:[0,.5,2.2,0,-1,30],count:1},
    {name:'rear',hit:[0,.5,-2.2,0,1,24],count:1},
    {name:'front-corner',hit:[1,.48,1.6,-.7,-.7,16],count:1},
    {name:'rear-corner',hit:[-1,.48,-1.6,.7,.7,16],count:1},
    {name:'scrape',hit:[1.02,.48,.1,-.2,-.98,3],count:20},
  ];
  for(const scenario of scenarios) {
    await page.evaluate(async s=>{
      const view=window.fixture();view.selectModel(0);
      const {Cage}=await import('/src/softbody.js');const cage=new Cage();
      for(let n=0;n<s.count;n++){cage.hit(...s.hit);for(let i=0;i<90;i++)cage.step(1/60);}
      view.showcar.userData.updateDamage(cage);
      view.render();
      view.camera.position.set(s.name==='rear-corner'?-6:6,2.4,s.name.startsWith('rear')?-5:5);
      view.camera.lookAt(0,.65,0);
      view.camera.fov=33;view.camera.updateProjectionMatrix();view.renderer.render(view.garage,view.camera);
    },scenario);
    await page.waitForTimeout(350);
    await page.locator('canvas').screenshot({path:`${out}/${version}-${scenario.name}.png`});
  }
  if(errors.length)throw Error(errors.join('\n'));
  await page.close();
} finally {await context.close();await browser.close();}
