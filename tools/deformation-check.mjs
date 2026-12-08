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
