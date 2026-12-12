import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const {results}=JSON.parse(execFileSync(process.execPath,['tools/deformation-cases.mjs'],{encoding:'utf8'}));
const byName=Object.fromEntries(results.map(r=>[r.name,r]));
for(const r of results) {
  assert.ok(r.minLateralGap>=.099 && r.minLength>=.099 && r.minHeight>=.099, `${r.name}: cage node ordering`);
  assert.ok(r.minJacobian>.1, `${r.name}: inverted or nearly collapsed cell corner`);
}
for(const name of ['side-moderate','side-repeated']) {
  assert.ok(byName[name].minWidth>=1.30 && byName[name].minLateralGap>=.449, `${name}: cabin clearance`);
}
assert.ok(byName['glancing-repeated'].minLength>=.65);
assert.ok(byName['glancing-repeated'].peakShell>.01 && byName['glancing-repeated'].peakShell<.12);
assert.ok(byName['front-low'].peakShell>.02);
assert.ok(byName['front-severe'].peakShell>.35 && byName['front-severe'].peakFrame>.05);
assert.ok(byName['side-extreme'].peakFrame>.05);
const side=byName['side-moderate'];
assert.ok(Math.abs(side.nearSide[0])>2*Math.abs(side.oppositeSide[0]));
assert.ok(Math.abs(side.roofCenter[0])<.20);
console.log('Cage ordering, locality, moderate cabin and severe crush checks passed');

// The frame moves under overload. Check the moving side boundary throughout
// each impact and rebound, including the opposite side and the upper rail.
const {Cage}=await import('../src/softbody.js');
for(const side of [-1,1]){
  const cage=new Cage(),base=cage.points.slice();
  for(const speed of [5,10,15,25,35]){
    cage.hit(side*1.02,.48,0,-side,0,speed);
    for(let tick=0;tick<90;tick++){
      cage.step(1/60);
      for(let z=1;z<=3;z++)for(let y=0;y<2;y++){
        const i=3*(side+1+3*(y+2*z));
        const travel=side*(base[i]+cage.frameOffset[i]-cage.points[i]);
        assert.ok(travel<=(y ? .121 : .181),'door penetrated the moving beam envelope');
      }
    }
  }
  assert.ok(Math.max(...cage.frameOffset.map(Math.abs))>.2);
}

// Sustained loads reach a travel stop. Do not keep rebuilding all the
// frame-mounted meshes, but do invalidate them when a fresh rail bends.
const loaded = new Cage();
let movements = 0;
for (let tick = 0; tick < 110; tick++) {
  const previous = loaded.frameOffset.slice();
  loaded.hit(1, .56, 0, -1, 0, 14);
  loaded.step(1/60);
  if (previous.some((v, i) => v !== loaded.frameOffset[i])) movements++;
  assert.equal(loaded.frameRevision, movements);
}
assert.ok(movements > 0 && movements < 55);
loaded.hit(0, .5, -2.2, 0, 1, 30);
assert.equal(loaded.frameRevision, movements + 1);
console.log('Repeated hits produced', movements, 'distinct frame updates in 110 ticks');
