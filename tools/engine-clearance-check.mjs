// Sample the Kestrel's rendered hood against its translated V8 block AABB.
// This is not a whole-car or continuous collision test.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const url=process.argv[2]||'http://127.0.0.1:5175';
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage();
  await page.route('**/__clearance-check',route=>route.fulfill({contentType:'text/html',body:'<script type="module">'+
    'import {loadBodies,makeVehicle} from "/src/vehicles.js";import {carspecs} from "/src/circuits.js";import {Cage,skinWeights} from "/src/softbody.js";'+
    'window.fixture={bodies:await loadBodies(),makeVehicle,carspecs,Cage,skinWeights};</script>'}));
  await page.goto(url+'/__clearance-check');await page.waitForFunction(()=>!!window.fixture);
  const results=await page.evaluate(()=>{
    const {bodies,makeVehicle,carspecs,Cage,skinWeights}=window.fixture,spec=carspecs[0];
    return [{name:'moderate',speed:10,count:1},{name:'severe',speed:30,count:1},{name:'repeated',speed:25,count:4}].map(test=>{
      const model=makeVehicle(bodies,spec,spec.color,spec.number,spec.accent),cage=new Cage();
      for(let n=0;n<test.count;n++){cage.hit(0,.5,2.2,0,-1,test.speed);for(let i=0;i<90;i++)cage.step(1/60);}
      model.userData.updateDamage(cage);
      const shift=[0,0,0];
      for(const [node,w] of skinWeights(0,.46,1.34))for(let k=0;k<3;k++)shift[k]+=w*cage.frameOffset[node+k];
      const pos=model.getObjectByName('hood').children[0].geometry.attributes.position;
      let inside=0,depth=0;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i)-shift[0],y=pos.getY(i)+.89-shift[1],z=pos.getZ(i)+1.44-shift[2];
        if(Math.abs(x)<.31&&z>.97&&z<1.71&&y>.29&&y<.63){inside++;depth=Math.max(depth,.63-y);}
      }
      model.userData.dispose();return {...test,inside,depth,engineShift:shift};
    });
  });
  for(const r of results)assert.equal(r.inside,0,JSON.stringify(r));
  assert.ok(Math.abs(results[1].engineShift[2])>.01,'severe case must move the underlying engine');
  console.log(JSON.stringify(results,null,2));
} finally {await browser.close();}
