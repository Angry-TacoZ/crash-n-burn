import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const result={};
for (const revision of ['0069254','6faf216','working']) {
  result[revision]={};
  for (const name of ['kestrel','vector','hauler']) {
    const path=`public/cars/${name}.glb`;
    const bytes=revision==='working'?fs.readFileSync(path):execFileSync('git',['show',`${revision}:${path}`],{maxBuffer:10_000_000});
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    let vertices=0,triangles=0,deformVertices=0;
    scene.traverse(o=>{if(!o.isMesh)return; const g=o.geometry,n=g.index?.count ?? g.attributes.position.count; vertices+=g.attributes.position.count; triangles+=n/3; if(!Number.isInteger(o.userData.wheel)) deformVertices+=n;});
    result[revision][name]={vertices,triangles,deformVertices};
  }
}
fs.writeFileSync('verification/car-graphics-polish/mesh-counts.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
