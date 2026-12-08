import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const url=process.argv[2]||'http://127.0.0.1:5175';
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage();
  await page.route('**/__roles-check',route=>route.fulfill({contentType:'text/html',body:'<script type="module">'+
    'import {loadBodies,makeVehicle} from "/src/vehicles.js";import {carspecs} from "/src/circuits.js";import {Cage} from "/src/softbody.js";'+
    'window.fixture={bodies:await loadBodies(),makeVehicle,carspecs,Cage};</script>'}));
  await page.goto(url+'/__roles-check');await page.waitForFunction(()=>!!window.fixture);
  const results=await page.evaluate(async ()=>{
    const {bodies,makeVehicle,carspecs,Cage}=window.fixture;
    const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
    return Promise.all(carspecs.map(async spec=>{
      const source=await new GLTFLoader().loadAsync(`/cars/${spec.key}.glb`);
      let firstCount=0;
      source.scene.traverse(o=>{if(!firstCount&&o.isMesh&&o.userData.damageRole==='mechanical')firstCount=o.geometry.index?.count??o.geometry.attributes.position.count;});
      const model=makeVehicle(bodies,spec,spec.color,spec.number,spec.accent),cage=new Cage();
      const mechanics=model.getObjectByName('mechanical')?.children[0],glass=model.getObjectByName('glass')?.children[0];
      if(!mechanics||!glass)return {name:spec.key,missing:true};
      const pos=mechanics.geometry.attributes.position,before=pos.array.slice();
      // Uniform structural translation must move each component without stretch
      // and must not shatter the glass.
      for(let i=0;i<cage.frameOffset.length;i+=3)cage.frameOffset[i]=.1;
      cage.revision++;cage.frameRevision++;model.userData.updateDamage(cage);
      let translationError=0;
      for(let i=0;i<pos.count;i++)translationError=Math.max(translationError,Math.abs(pos.getX(i)-before[i*3]-.1),Math.abs(pos.getY(i)-before[i*3+1]),Math.abs(pos.getZ(i)-before[i*3+2]));
      const glassAfterTranslation=glass.visible;
      const previous=pos.array.slice();
      for(let i=0;i<cage.frameOffset.length;i+=3)cage.frameOffset[i]=.02*((i/3)%3);
      cage.revision++;cage.frameRevision++;model.userData.updateDamage(cage);
      const d=[pos.getX(0)-previous[0],pos.getY(0)-previous[1],pos.getZ(0)-previous[2]];
      let rigidError=0;
      for(let i=0;i<firstCount;i++)for(let k=0;k<3;k++)rigidError=Math.max(rigidError,Math.abs(pos.array[i*3+k]-previous[i*3+k]-d[k]));
      // Distortion rather than uniform motion triggers the visual failure cue.
      cage.frameOffset[3*(0+3*(0+2*1))]=-.35;
      cage.revision++;cage.frameRevision++;model.userData.updateDamage(cage);
      const glassAfterDistortion=glass.visible;
      model.userData.dispose();
      return {name:spec.key,firstCount,translationError,rigidError,glassAfterTranslation,glassAfterDistortion};
    }));
  });
  for(const r of results)assert.ok(!r.missing&&r.firstCount>0&&r.translationError<1e-5&&r.rigidError<1e-5&&r.glassAfterTranslation&&!r.glassAfterDistortion,JSON.stringify(r));
  console.log(JSON.stringify(results,null,2));
} finally {await browser.close();}
