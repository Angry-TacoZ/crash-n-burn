import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chromium'});
try{
  const page=await browser.newPage();
  await page.route('**/__clear',r=>r.fulfill({contentType:'text/html',body:'<canvas></canvas>'}));
  await page.goto((process.argv[2]||'http://127.0.0.1:5175')+'/__clear');
  const results=await page.evaluate(async()=>{
    const {loadBodies,makeVehicle}=await import('/src/vehicles.js');
    const {carspecs}=await import('/src/circuits.js');
    const {Cage}=await import('/src/softbody.js');
    const {newTires}=await import('/src/tires.js');
    const {updateTireMounts}=await import('/src/race.js');
    const {Vector3,Triangle,Ray}=await import('/node_modules/three/build/three.module.js');
    const bodies=await loadBodies(),results=[];
    // Intersect the actual exported triangle edges in both directions.
    function crosses(a,b){
      const ray=new Ray(),point=new Vector3();
      for(const [u,v] of [[a.a,a.b],[a.b,a.c],[a.c,a.a]]){
        ray.origin.copy(u);ray.direction.subVectors(v,u);
        const length=ray.direction.lengthSq();
        ray.direction.normalize();
        if(ray.intersectTriangle(b.a,b.b,b.c,false,point)&&point.distanceToSquared(u)<=length)return true;
      }
      return false;
    }
    function triangles(mesh){
      const {position}=mesh.geometry.attributes,index=mesh.geometry.index;
      const list=[];
      for(let i=0;i<(index?.count??position.count);i+=3){
        const tri=new Triangle();
        for(const [j,v] of [tri.a,tri.b,tri.c].entries())
          v.fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld);
        list.push(tri);
      }
      return list;
    }
    for(const spec of carspecs)for(const speed of [0,8,18,30]){
      const model=makeVehicle(bodies,spec,spec.color,spec.number,spec.accent);
      const car={cage:new Cage(),tires:newTires(),panelLoad:{}};
      car.cage.hit(1,.48,1.43,-.8,-.6,speed);
      for(let n=0;n<90;n++)car.cage.step(1/60);
      updateTireMounts(car);model.userData.updateDamage(car.cage);
      model.userData.updateWheels(0,0,car);model.updateMatrixWorld(true);
      const wheel=model.userData.panels.get('wheel3'),tire=model.userData.panels.get('tire3');
      const center=wheel.position.clone(),point=new Vector3();
      const body=['body','nose','hood','doorL'].flatMap(key=>triangles(model.getObjectByName(key).children[0]))
        .filter(t=>t.closestPointToPoint(center,point).distanceTo(center)<.39);
      for(const pressure of [0,1]){
        car.tires[3].pressure=pressure;
        let contacts=0,hubGap=Infinity;
        for(let step=-6;step<=6;step++){
          model.userData.updateWheels(0,.09*step,car);model.updateMatrixWorld(true);
          const rubber=triangles(tire.children[0]);
          for(const t of body)hubGap=Math.min(hubGap,t.closestPointToPoint(center,point).distanceTo(center));
          if(body.some(t=>rubber.some(b=>crosses(t,b)||crosses(b,t))))contacts++;
        }
        results.push({car:spec.key,speed,pressure,contacts,hubGap:Math.min(.39,hubGap),
          radiusScale:tire.scale.y,mount:Math.hypot(...car.tires[3].mount)});
      }
      model.userData.dispose();
    }
    for(const spec of carspecs)for(const side of [-1,1])for(const speed of [9,18,30]){
      const model=makeVehicle(bodies,spec,spec.color,spec.number,spec.accent);
      const car={cage:new Cage(),tires:newTires(),panelLoad:{}};
      car.cage.hit(side,.48,0,-side,0,speed);
      model.updateMatrixWorld(true);
      const structure=model.getObjectByName('structure').children[0];
      const supports=triangles(structure).map((t,i)=>side*t.a.x>.6&&side*t.a.x<.78&&t.a.y<.8?i:-1).filter(i=>i>=0);
      const panel=model.getObjectByName(side>0?'doorL':'doorR').children[0];
      const skin=triangles(panel).map((t,i)=>t.a.y<.8?i:-1).filter(i=>i>=0);
      let contacts=0;
      for(let tick=0;tick<90;tick++){
        car.cage.step(1/60);model.userData.updateDamage(car.cage);
        const bars=triangles(structure),door=triangles(panel);
        if(skin.some(i=>supports.some(j=>crosses(door[i],bars[j])||crosses(bars[j],door[i]))))contacts++;
      }
      results.push({car:spec.key,side,speed,contacts,supports:supports.length,skin:skin.length});
      model.userData.dispose();
    }
    return results;
  });
  console.log(JSON.stringify(results,null,2));
  for(const r of results){
    if(r.side){
      assert.ok(r.supports>0 && r.skin>0 && !r.contacts,JSON.stringify(r));
      continue;
    }
    // The intact tire is enclosed by a 373 mm sphere. Allow shallow
    // interference in a crushed fender, never intrusion into the hub.
    assert.ok(r.hubGap>.36,JSON.stringify(r));
    if(r.speed<=8)assert.equal(r.contacts,0,JSON.stringify(r));
    if(r.speed>=18)assert.ok(r.mount>.01);
    assert.equal(r.radiusScale,r.pressure?1:.7);
  }
}finally{await browser.close();}
