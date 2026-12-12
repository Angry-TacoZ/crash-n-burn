// Compare the actual exported door boundaries with the surrounding body mesh.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';

for(const car of ['kestrel','vector','hauler']){
  const data=await fs.readFile('public/cars/'+car+'.glb');
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  scene.updateMatrixWorld(true);
  const points=mesh=>{
    const p=mesh.geometry.attributes.position;
    return Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
  };
  const body=points(scene.children.find(m=>m.name.startsWith('Stamped_bodywork')));
  for(const panel of ['doorL','doorR']){
    const rows=new Map();
    for(const mesh of scene.children.filter(m=>m.userData.panel===panel && /^(Door_race_skin|Composite_sill|Sill_flash)/.test(m.name))){
      for(const v of points(mesh)){
        if(!rows.has(v.z))rows.set(v.z,new Map());
        rows.get(v.z).set(v.y,v);
      }
    }
    assert.ok(rows.size>=5);
    const stations=[...rows.keys()].sort((a,b)=>a-b);
    for(const z of stations){
      const row=[...rows.get(z).values()].sort((a,b)=>a.y-b.y);
      const edge=z===stations[0]||z===stations.at(-1);
      for(const v of edge?row:[row[0],row.at(-1)]){
        assert.ok(body.some(b=>b.distanceTo(v)<1e-5),car+' '+panel+' unmatched seam '+v.toArray());
      }
    }
  }
  console.log(car+' both door perimeters match body vertices');
}
