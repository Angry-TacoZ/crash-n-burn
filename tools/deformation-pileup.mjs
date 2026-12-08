// Six-car contact fixture on the road course; the rest of the field remains
// present in the simulation but its colliders are disabled for isolation.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [dir='src',out='output/deformation-pileup.json',revision='working',mode='with-debris']=process.argv.slice(2);
const {Race,readyPhysics,neutral}=await import(pathToFileURL(path.resolve(dir,'race.js')));
const {circuits}=await import(pathToFileURL(path.resolve(dir,'circuits.js')));
await readyPhysics;
const race=new Race(circuits[1]);
try {
  const cars=[race.player,...race.cars.filter(c=>c!==race.player).slice(0,5)];
  for(const car of race.cars)if(!cars.includes(car))car.collider.setEnabled(false);
  race.autoDrive=()=>neutral;
  if(mode==='no-debris') race.prepareDebris=()=>{race.debris.length=0;return 1;};
  cars.forEach((car,i)=>race.place(car,90-i*5.8,0,i?20:0));
  race.phase='green';
  const peaks=Array(cars.length).fill(0),frames=Array(cars.length).fill(0),parts=Array(cars.length).fill(0),gaps=Array(cars.length).fill(Infinity);
  for(let step=0;step<240;step++){
    race.step(neutral);
    cars.forEach((car,i)=>{
      peaks[i]=Math.max(peaks[i],...car.cage.offset.map(Math.abs));
      frames[i]=Math.max(frames[i],...car.cage.frameOffset.map(Math.abs));
      parts[i]=Math.max(parts[i],car.lostParts.size);
      for(let z=0;z<5;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        const a=3*(x+3*(y+2*z));gaps[i]=Math.min(gaps[i],car.cage.points[a+3]-car.cage.points[a]);
      }
    });
  }
  const result={revision,mode,dt:1/60,steps:240,contacts:race.contacts,
    cars:cars.map((c,i)=>({model:c.spec.key,peakShell:peaks[i],peakFrame:frames[i],minLateralGap:gaps[i],peakParts:parts[i],damage:c.cage.damage}))};
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
} finally {race.dispose();}
