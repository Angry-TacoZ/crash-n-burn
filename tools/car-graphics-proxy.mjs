// Serve a historical set of GLBs with the unchanged current application code.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
const [revision, port, hullRevision = revision] = process.argv.slice(2);
const models = Object.fromEntries(['kestrel', 'vector', 'hauler'].map(name =>
  [name, revision === 'working' ? null : execFileSync('git', ['show', `${revision}:public/cars/${name}.glb`], {maxBuffer: 10_000_000})]));
createServer(async (req, res) => {
  const match = req.url.match(/^\/cars\/(kestrel|vector|hauler)\.glb(?:\?.*)?$/);
  if (match && models[match[1]]) { res.writeHead(200, {'content-type': 'model/gltf-binary'}); res.end(models[match[1]]); return; }
  if (req.url.startsWith('/src/debris-panels.json') && hullRevision !== 'working') {
    const json=execFileSync('git',['show',`${hullRevision}:src/debris-panels.json`]);
    res.writeHead(200,{'content-type':'text/javascript'}); res.end(`export default ${json.toString()}`); return;
  }
  try {
    const upstream = await fetch(`http://127.0.0.1:5175${req.url}`);
    res.writeHead(upstream.status, Object.fromEntries(upstream.headers));
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch { res.writeHead(502); res.end(); }
}).listen(Number(port), '127.0.0.1');
