// Local factorial controls: change cage or detached-part construction alone.
// First run deformation-base-race-source.mjs to extract the pinned baseline.
import fs from 'node:fs';
import path from 'node:path';
const base='output/deformation-base/src';
if(!fs.existsSync(path.join(base,'race.js')))throw Error('Run tools/deformation-base-race-source.mjs first');
for(const name of ['candidate-cage-old-debris','old-cage-candidate-debris'])
  fs.cpSync('src',`output/${name}/src`,{recursive:true});
for(const name of ['debris.js','debris-panels.json'])
  fs.copyFileSync(path.join(base,name),`output/candidate-cage-old-debris/src/${name}`);
fs.copyFileSync(path.join(base,'softbody.js'),'output/old-cage-candidate-debris/src/softbody.js');
