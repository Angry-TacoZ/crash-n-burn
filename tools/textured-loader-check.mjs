// Synthetic glTF-loader result exercises material semantics without external assets.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const url=process.argv[2]||'http://127.0.0.1:5175';
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage();
  await page.goto(url);
  const result=await page.evaluate(async ()=>{
    const transformed=await (await fetch('/src/vehicles.js')).text();
    const threeUrl=transformed.match(/import \* as T from "([^"]+)"/)[1];
    const loaderUrl=transformed.match(/import \{ GLTFLoader \} from "([^"]+)"/)[1];
    const T=await import(threeUrl);
    const {GLTFLoader}=await import(loaderUrl);
    const texture=new T.DataTexture(new Uint8Array([255,255,255,128]),1,1);texture.channel=1;
    const normal=new T.DataTexture(new Uint8Array([128,128,255,255]),1,1);normal.channel=2;
    const material=new T.MeshStandardMaterial({map:texture,normalMap:normal,transparent:true,alphaTest:.37,opacity:.6,vertexColors:true});
    const geometry=new T.BoxGeometry();
    geometry.setAttribute('uv1',geometry.attributes.uv.clone());
    geometry.setAttribute('uv2',geometry.attributes.uv.clone());
    const colors=new Float32Array(geometry.attributes.position.count*4);
    for(let i=0;i<colors.length;i+=4)colors.set([.2,.4,.6,.5],i);
    geometry.setAttribute('color',new T.BufferAttribute(colors,4));
    GLTFLoader.prototype.loadAsync=async ()=>{const scene=new T.Group();scene.add(new T.Mesh(geometry,material));return {scene};};
    const {loadBodies}=await import('/src/vehicles.js');
    const bodies=await loadBodies();
    const part=bodies[0].get('body');
    return {uv1:!!part.g.attributes.uv1,uv2:!!part.g.attributes.uv2,channel:part.material.map.channel,normalChannel:part.material.normalMap.channel,
      color:[...part.g.attributes.color.array.slice(0,4)],transparent:part.material.transparent,
      alphaTest:part.material.alphaTest,opacity:part.material.opacity};
  });
  assert.ok(result.uv1&&result.uv2&&result.channel===1&&result.normalChannel===2&&result.transparent&&
    result.color.every((v,i)=>Math.abs(v-[.2,.4,.6,.5][i])<1e-6)&&Math.abs(result.alphaTest-.37)<1e-6&&Math.abs(result.opacity-.6)<1e-6,JSON.stringify(result));
  console.log(JSON.stringify(result));
} finally {await browser.close();}
