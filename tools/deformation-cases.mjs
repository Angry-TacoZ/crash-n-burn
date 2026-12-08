// Reproducible cage-only cases: distances in metres, velocities in m/s.
import fs from 'node:fs';
import path from 'node:path';
const { Cage } = await import(process.argv[4] || '../src/softbody.js');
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
  let minLength=Infinity,minHeight=Infinity,minJacobian=Infinity;
  for(let z=0;z<5;z++) for(let x=0;x<3;x++) {
    minHeight=Math.min(minHeight,cage.points[node(x,1,z)+1]-cage.points[node(x,0,z)+1]);
    if(z<4) for(let y=0;y<2;y++) minLength=Math.min(minLength,cage.points[node(x,y,z+1)+2]-cage.points[node(x,y,z)+2]);
  }
  // Trilinear cell Jacobian at all eight corners. Axis ordering alone does
  // not exclude inverted/sheared cells, so record the signed determinant.
  const p=cage.points;
  const vector=(a,b)=>[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]];
  for(let z=0;z<4;z++)for(let x=0;x<2;x++)
    for(let az=0;az<2;az++)for(let ay=0;ay<2;ay++)for(let ax=0;ax<2;ax++){
      const u=vector(node(x,ay,z+az),node(x+1,ay,z+az));
      const v=vector(node(x+ax,0,z+az),node(x+ax,1,z+az));
      const w=vector(node(x+ax,ay,z),node(x+ax,ay,z+1));
      const determinant=u[0]*(v[1]*w[2]-v[2]*w[1])-u[1]*(v[0]*w[2]-v[2]*w[0])+u[2]*(v[0]*w[1]-v[1]*w[0]);
      minJacobian=Math.min(minJacobian,determinant);
    }
  results.push({...test,rows,minWidth:Math.min(...rows.map(r=>r.width)),
    minLateralGap:Math.min(...rows.flatMap(r=>[r.leftGap,r.rightGap])),minLength,minHeight,minJacobian,
    peakShell:Math.max(...cage.offset.map(Math.abs)),peakFrame:Math.max(...cage.frameOffset.map(Math.abs)),
    roofCenter:[...Array(3)].map((_,k)=>cage.offset[node(1,1,2)+k]),
    nearSide:[...Array(3)].map((_,k)=>cage.offset[node(test.hit[0]>=0?2:0,0,2)+k]),
    oppositeSide:[...Array(3)].map((_,k)=>cage.offset[node(test.hit[0]>=0?0:2,0,2)+k])});
}
const output={revision:process.argv[3]||'unrecorded',dt:1/60,settleSteps:90,results};
if(process.argv[2]) {
  fs.mkdirSync(path.dirname(process.argv[2]),{recursive:true});
  fs.writeFileSync(process.argv[2],JSON.stringify(output,null,2)+'\n');
}
else console.log(JSON.stringify(output,null,2));
