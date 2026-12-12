// Extract the pinned pre-redesign cage for the paired matrix. Only the import
// path changes because the temporary copy lives under output/.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
fs.mkdirSync('output',{recursive:true});
const source=execFileSync('git',['show','9d8a9ba71a41089f79a3964c8976130ed56bb7a9:src/softbody.js'],{encoding:'utf8'});
fs.writeFileSync('output/softbody-baseline.mjs',source.replace('"./circuits.js"','"../src/circuits.js"'));
