// Fixed wall-contact cases through the real Rapier event and race update path.
// Pass a source directory, output path and revision identifier.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [dir='src',out='output/race-matrix.json',revision='working']=process.argv.slice(2);
const {Race,readyPhysics}=await import(pathToFileURL(path.resolve(dir,'race.js')));
const {circuits}=await import(pathToFileURL(path.resolve(dir,'circuits.js')));
await readyPhysics;
const cases=[
  {name:'front-low',kind:'front',normal:4,along:0},
  {name:'front-moderate',kind:'front',normal:10,along:0},
  {name:'front-severe',kind:'front',normal:30,along:0},
  {name:'rear-moderate',kind:'rear',normal:12,along:0},
  {name:'side-moderate',kind:'side',normal:9,along:0},
  {name:'front-corner',kind:'corner',normal:18,along:0},
  {name:'rear-corner',kind:'rear-corner',normal:18,along:0},
  {name:'wall-glance',kind:'side',normal:2,along:20},
  {name:'wall-scrape',kind:'side',normal:3,along:25},
];
const results=[];
for(const test of cases) {
  const race=new Race(circuits[0]);
  try {
    const c=race.player,station=race.track.length/2,p=race.track.sample(station);
    for(const other of race.cars)if(other!==c)other.collider.setEnabled(false);
    const side=test.kind==='side';
    race.place(c,station,race.track.wallOffset(station,1)-(side?1.3:3.92),0);
    let yaw=side?Math.atan2(p.tx,p.tz):Math.atan2(-p.tz,p.tx);
    if(test.kind==='rear'||test.kind==='rear-corner')yaw+=Math.PI;
    if(test.kind==='corner'||test.kind==='rear-corner')yaw+=.35;
    c.yaw=yaw;c.body.setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},true);
    c.body.setLinvel({x:p.tx*test.along-p.tz*test.normal,y:0,z:p.tz*test.along+p.tx*test.normal},true);
    race.phase='green';
    let peak=0,frame=0,minGap=Infinity;
    for(let i=0;i<120;i++) {
      race.step();
      peak=Math.max(peak,...c.cage.offset.map(Math.abs));frame=Math.max(frame,...c.cage.frameOffset.map(Math.abs));
      for(let z=0;z<5;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        const a=3*(x+3*(y+2*z));minGap=Math.min(minGap,c.cage.points[a+3]-c.cage.points[a]);
      }
    }
    results.push({...test,contacts:race.contacts,wallHits:race.wallHits,damage:c.cage.damage,peakShell:peak,peakFrame:frame,minLateralGap:minGap,lostParts:[...c.lostParts]});
  } finally {race.dispose();}
}
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify({revision,dt:1/60,steps:120,results},null,2)+'\n');
console.log(JSON.stringify({revision,results},null,2));
