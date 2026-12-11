import assert from 'node:assert/strict';
import {Cage} from '../src/softbody.js';
import {Race,readyPhysics} from '../src/race.js';
import {carspecs,circuits} from '../src/circuits.js';
await readyPhysics;
function sample(profile,hit){
  const cage=new Cage(profile);
  cage.hit(...hit);
  for(let i=0;i<90;i++)cage.step(1/60);
  return {shell:Math.max(...cage.offset.map(Math.abs)),frame:Math.max(...cage.frameOffset.map(Math.abs))};
}
const front=[0,.5,2.2,0,-1,24],side=[1,.5,0,-1,0,24],tap=[0,.5,2.2,0,-1,6];
assert.ok(sample({shellStiffness:2},tap).shell<sample({},tap).shell);
assert.ok(sample({frameStiffness:2},front).frame<sample({},front).frame);
assert.equal(sample({shellStiffness:2},front).frame,sample({},front).frame);
assert.ok(sample({cabinStiffness:2},side).frame<sample({},side).frame);
for (const value of [0,-1,NaN,Infinity])assert.throws(()=>new Cage({shellStiffness:value}),RangeError);
const saved=carspecs[2].damage;
carspecs[2].damage={shellStiffness:1.12,frameStiffness:1.2,cabinStiffness:1.4};
const race=new Race(circuits[1],2);
try{
  for(const car of race.cars)assert.equal(car.cage.cabinStiffness,car.spec===carspecs[2]?1.4:1);
}finally{
  race.dispose();
  if(saved===undefined)delete carspecs[2].damage;
  else carspecs[2].damage=saved;
}
console.log('Independent vehicle shell, frame extension and cabin stiffness passed');
