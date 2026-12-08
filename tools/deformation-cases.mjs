// Reproducible cage-only cases: distances in metres, velocities in m/s.
import fs from 'node:fs';
import { Cage } from '../src/softbody.js';
const cases = [
  {name:'front-low',hit:[0,.5,2.2,0,-1,4],count:1},
  {name:'front-moderate',hit:[0,.5,2.2,0,-1,10],count:1},
  {name:'front-severe',hit:[0,.5,2.2,0,-1,30],count:1},
  {name:'rear-moderate',hit:[0,.5,-2.2,0,1,10],count:1},
  {name:'side-moderate',hit:[1.02,.48,0,-1,0,10],count:1},
  {name:'front-corner',hit:[1,.48,1.6,-.7,-.7,16],count:1},
  {name:'rear-corner',hit:[-1,.48,-1.6,.7,.7,16],count:1},
  {name:'side-repeated',hit:[1.02,.48,0,-1,0,13],count:4},
  {name:'side-extreme',hit:[1.02,.48,0,-1,0,35],count:8},
  {name:'glancing-repeated',hit:[1.02,.48,.1,-.2,-.98,3],count:20},
];
const node=(x,y,z)=>3*(x+3*(y+2*z));
const results=[];
for (const test of cases) {
  const cage=new Cage();
  for(let n=0;n<test.count;n++) {
    cage.hit(...test.hit);
    for(let i=0;i<90;i++) cage.step(1/60);
  }
  const rows=[];
  for(let z=0;z<5;z++) for(let y=0;y<2;y++) {
    const left=node(0,y,z),mid=node(1,y,z),right=node(2,y,z);
    rows.push({z,y,width:cage.points[right]-cage.points[left],
      leftGap:cage.points[mid]-cage.points[left],rightGap:cage.points[right]-cage.points[mid]});
  }
  let minLength=Infinity,minHeight=Infinity;
  for(let z=0;z<5;z++) for(let x=0;x<3;x++) {
    minHeight=Math.min(minHeight,cage.points[node(x,1,z)+1]-cage.points[node(x,0,z)+1]);
    if(z<4) for(let y=0;y<2;y++) minLength=Math.min(minLength,cage.points[node(x,y,z+1)+2]-cage.points[node(x,y,z)+2]);
  }
  results.push({...test,rows,minWidth:Math.min(...rows.map(r=>r.width)),
    minLateralGap:Math.min(...rows.flatMap(r=>[r.leftGap,r.rightGap])),minLength,minHeight,
    peakShell:Math.max(...cage.offset.map(Math.abs)),peakFrame:Math.max(...cage.frameOffset.map(Math.abs)),
    roofCenter:[...Array(3)].map((_,k)=>cage.offset[node(1,1,2)+k]),
    nearSide:[...Array(3)].map((_,k)=>cage.offset[node(test.hit[0]>=0?2:0,0,2)+k]),
    oppositeSide:[...Array(3)].map((_,k)=>cage.offset[node(test.hit[0]>=0?0:2,0,2)+k])});
}
const output={revision:process.argv[3]||'unrecorded',dt:1/60,settleSteps:90,results};
if(process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify(output,null,2)+'\n');
else console.log(JSON.stringify(output,null,2));
