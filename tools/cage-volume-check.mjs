import assert from 'node:assert/strict';
import {Cage} from '../src/softbody.js';
const node=(x,y,z)=>3*(x+3*(y+2*z));
function minimum(p){
  let min=Infinity;
  for(let z=0;z<4;z++)for(let x=0;x<2;x++)
    for(let az=0;az<2;az++)for(let ay=0;ay<2;ay++)for(let ax=0;ax<2;ax++){
      const a=node(x,ay,z+az),b=node(x+ax,0,z+az),c=node(x+ax,ay,z);
      const ux=p[a+3]-p[a],uy=p[a+4]-p[a+1],uz=p[a+5]-p[a+2];
      const vx=p[b+9]-p[b],vy=p[b+10]-p[b+1],vz=p[b+11]-p[b+2];
      const wx=p[c+18]-p[c],wy=p[c+19]-p[c+1],wz=p[c+20]-p[c+2];
      min=Math.min(min,ux*(vy*wz-vz*wy)-uy*(vx*wz-vz*wx)+uz*(vx*wy-vy*wx));
    }
  return min;
}
function checkBeams(p,frame){
  for(let z=1;z<=3;z++)for(let y=0;y<2;y++)for(const side of [-1,1]){
    const i=node(1+side,y,z);
    assert.ok(side*(frame[i]-p[i])<=(y ? .12001 : .18001),'volume relaxation crossed a beam');
  }
}
let seed=43;
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
const minima={frame:Infinity,rest:Infinity,points:Infinity};
const frame=new Float32Array(90);
for(let trial=0;trial<100;trial++){
  const cage=new Cage(),base=cage.points.slice();
  for(let hit=0;hit<16;hit++){
    const side=random()<.5?-1:1,end=random()<.5?-1:1;
    const a=random()*Math.PI/2;
    cage.hit(side*(.5+.55*random()),.35+random()*.45,end*(1+1.35*random()),-side*Math.cos(a),-end*Math.sin(a),10+random()*36);
    for(let i=0;i<90;i++)frame[i]=base[i]+cage.frameOffset[i];
    checkBeams(cage.rest,frame);
    minima.frame=Math.min(minima.frame,minimum(frame));
    minima.rest=Math.min(minima.rest,minimum(cage.rest));
    for(let tick=0;tick<20;tick++){
      cage.step(1/60);
      checkBeams(cage.points,frame);
      minima.points=Math.min(minima.points,minimum(cage.points));
    }
  }
}
console.log(minima);
for(const [name,min] of Object.entries(minima))assert.ok(min>.09,name+' collapsed or inverted');
