// Extract the Blender panel vertices used for convex contacts at release.
import fs from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Vector3 } from "three";
const out = {};
for (const key of ["kestrel", "vector", "hauler"]) {
  const file = await fs.readFile(
    new URL("../public/cars/" + key + ".glb", import.meta.url),
  );
  const { scene } = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    "",
  );
  scene.updateMatrixWorld(true);
  const groups = new Map(),
    point = new Vector3();
  scene.traverse((obj) => {
    const panel = obj.userData.panel;
    if (!obj.isMesh || !panel) return;
    if (!groups.has(panel)) groups.set(panel, new Set());
    const pos = obj.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      groups.get(panel).add(
        point
          .toArray()
          .map((x) => Math.round(x * 1000))
          .join(","),
      );
    }
  });
  out[key] = Object.fromEntries(
    [...groups].map(([panel, points]) => [
      panel,
      [...points].flatMap((p) => p.split(",").map(Number)),
    ]),
  );
}
await fs.writeFile(
  new URL("../src/debris-panels.json", import.meta.url),
  JSON.stringify(out) + "\n",
);
