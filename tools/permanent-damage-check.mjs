import assert from 'node:assert/strict';
import {Cage} from '../src/softbody.js';

// Seed a dent far from subsequent contacts. Check the permanent layer
// immediately, then check the moving layer through rebound and settlement.
for (const kind of ['front','rear','side','alternating']) {
  const c=new Cage(), end=kind==='rear'?1:-1;
  c.hit(0,.5,end*2.2,0,-end,9);
  const anchor=end<0?5:77;
  const initial=Math.abs(c.rest[anchor]-c.frame[anchor]);
  let minimum=initial, maxIntrusion=0;
  for(let hit=0;hit<24;hit++){
    const side=hit%2?1:-1;
    const load=kind==='alternating'?[side,.5,1.3,-side*Math.cos(.8),-Math.sin(.8),30]
      :kind==='side'?[1,.48,.45,-1,0,28]:[0,.5,-end*2.2,0,end,30];
    c.hit(...load);
    minimum=Math.min(minimum,Math.abs(c.rest[anchor]-c.frame[anchor]));
    for(let tick=-1;tick<75;tick++){
      if(tick>=0)c.step(1/60);
      const p=tick<0?c.rest:c.points;
      for(let z=1;z<=3;z++)for(let y=0;y<2;y++)for(const sign of [-1,1]){
        const i=3*(sign+1+3*(y+2*z));
        maxIntrusion=Math.max(maxIntrusion,sign*(c.frame[i]-p[i])-(y ? .12 : .18));
      }
    }
  }
  console.log({kind,initial,minimum,maxIntrusion});
  assert.ok(initial>.4 && minimum>initial*.8,kind+' lost prior damage');
  assert.ok(maxIntrusion<1e-5);
}
