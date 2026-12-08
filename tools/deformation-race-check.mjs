import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
const out='output/deformation-race-check.json';
execFileSync(process.execPath,['tools/deformation-race-matrix.mjs','src',out,'working'],{stdio:'ignore'});
const {results}=JSON.parse(fs.readFileSync(out,'utf8'));
const by=Object.fromEntries(results.map(r=>[r.name,r]));
for(const r of results) {
  assert.ok(r.wallHits>0,`${r.name}: fixture did not contact wall`);
  assert.ok(r.minLateralGap>.1,`${r.name}: lateral cage crossing`);
}
assert.ok(by['front-low'].peakShell<by['front-moderate'].peakShell);
assert.ok(by['front-moderate'].peakShell<by['front-severe'].peakShell);
assert.ok(by['front-severe'].peakShell>.35&&by['front-severe'].peakFrame>.05&&by['front-severe'].lostParts.length>0);
assert.ok(by['side-moderate'].peakShell>.05&&by['side-moderate'].lostParts.length===0);
assert.ok(by['wall-scrape'].peakShell<by['side-moderate'].peakShell&&by['wall-scrape'].lostParts.length===0);
console.log('Rapier wall-contact severity, lateral ordering and detachment checks passed');
