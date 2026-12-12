// Extract the pinned baseline's source for the matched Rapier fixtures.
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
fs.mkdirSync('output/deformation-base',{recursive:true});
const archive=execFileSync('git',['archive','9d8a9ba71a41089f79a3964c8976130ed56bb7a9','src'],{maxBuffer:20_000_000});
const result=spawnSync('tar',['-x','-C','output/deformation-base'],{input:archive});
if(result.status!==0)throw Error(result.stderr.toString());
