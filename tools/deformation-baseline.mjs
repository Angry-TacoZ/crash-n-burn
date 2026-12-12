import { Cage } from '../src/softbody.js';
const results=[];
for(const hits of [1,4,12]) {
  const cage=new Cage();
  for(let n=0;n<hits;n++) {cage.hit(1.02,.48,0,-1,0,13); for(let i=0;i<90;i++) cage.step(1/60);}
  const rows=[];
  for(let y=0;y<2;y++) for(let z=0;z<5;z++) {
    const i=3*(3*(y+2*z));
    rows.push({layer:y,station:z,width:cage.points[i+6]-cage.points[i],rightOffset:cage.offset[i+6],verticalOffset:cage.offset[i+7]});
  }
  results.push({hits,minimumWidth:Math.min(...rows.map(r=>r.width)),rows});
}
console.log(JSON.stringify({baseline:'e1c89e928cc3b177fe1e027fdb5c8175063ad0fd',input:{contact:[1.02,.48,0],direction:[-1,0],speed:13,settleSteps:90,dt:1/60},results},null,2));
