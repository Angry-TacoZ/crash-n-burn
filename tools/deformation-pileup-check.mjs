import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
const run=(dir,out,revision,mode)=>{
  execFileSync(process.execPath,['tools/deformation-pileup.mjs',dir,out,revision,mode],{stdio:'ignore'});
  return JSON.parse(fs.readFileSync(out,'utf8'));
};
execFileSync(process.execPath,['tools/deformation-base-race-source.mjs']);
const current=run('src','output/pileup-check-current.json','current','with-debris');
const repeat=run('src','output/pileup-check-repeat.json','current','with-debris');
assert.deepEqual(repeat,current,'candidate fixture must be repeatable');
assert.ok(current.contacts>0&&current.cars.filter(c=>c.peakShell>.05).length>=2,'multiple cars should be damaged');
assert.ok(current.cars.some(c=>c.peakParts>0),'fixture must shed a component');
assert.ok(current.cars.every(c=>c.minLateralGap>.1),'lateral nodes must remain ordered');
const base=run('output/deformation-base/src','output/pileup-check-base-control.json','control','no-debris');
const candidate=run('src','output/pileup-check-candidate-control.json','control','no-debris');
assert.equal(candidate.contacts,base.contacts,'no-debris primary-contact count differs');
assert.deepEqual(candidate.cars.map(c=>c.damage),base.cars.map(c=>c.damage),'no-debris damage differs');
console.log('Six-car pileup repeatability, damage, separation and no-debris control passed');
