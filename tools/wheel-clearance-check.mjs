// A sphere enclosing the wheel and slick bounds every steering and spin angle.
// Exclude the attached suspension and hub assembly inside the wheel barrel.
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Triangle,Vector3} from 'three';
import fs from 'node:fs/promises';
import {panelSpecs} from '../src/panels.js';
for(const name of ['kestrel','vector','hauler']){
 const bytes=await fs.readFile('public/cars/'+name+'.glb');
 const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
 scene.updateMatrixWorld(true);
 for(let i=0;i<4;i++){
  const pivot=new Vector3(...panelSpecs['wheel'+i].center),tri=new Triangle(),p=new Vector3();
  let nearest=Infinity,radius=0;
  scene.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry, a=g.attributes.position;
   if(o.userData.wheel===i){
    for(let j=0;j<a.count;j++)radius=Math.max(radius,p.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld).distanceTo(pivot));
    return;
   }
   if(/^(Brake_rotor|Damper|Hub_carrier|Live_rear_axle|Rear_lateral_link|Rear_trailing_arm|Front_control_arm|Front_upright)/.test(o.name))return;
   for(let k=0;k<g.index.count;k+=3){
    for(const [j,v] of [tri.a,tri.b,tri.c].entries())v.fromBufferAttribute(a,g.index.getX(k+j)).applyMatrix4(o.matrixWorld);
    const d=tri.closestPointToPoint(pivot,p).distanceTo(pivot);
    nearest=Math.min(nearest,d);
   }
  });
  console.log(name,i,'clearance mm',Math.round((nearest-radius)*1000));
  assert.ok(radius>.35 && Number.isFinite(nearest) && nearest>radius);
 }
}
