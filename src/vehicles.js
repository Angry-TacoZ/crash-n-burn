import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { carspecs } from "./circuits.js";
import { panelSpecs, setPanelMountPose } from "./panels.js";
import { skinWeights } from "./softbody.js";
import { hoodCompression, hoodFold, rearDeckCompression, rearDeckFold, fenderLoads, fenderFlare, fenderIndex, clearWheel, wheelTravel, wheelMounts } from "./panel-deformation.js";

const styles = {
  TeamPaint: "#ffffff",
  Accent: "#fff3ca",
  Carbon: "#21262a",
  Rubber: "#282b2e",
  Glass: "#284352",
  Steel: "#7c8687",
  Bright: "#f4eedb",
  Brake: "#be2423",
  Rim: "#242930",
  Amber: "#daab50",
};
const finish = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.37,
  roughness: 0.32,
  side: T.DoubleSide,
});
const loader = new GLTFLoader();
const zeroCenter = [0,0,0];
const unitArchLoads = [1, 1, 1, 1];
function archWeights(position, [x, y, z]) {
  return Float32Array.from({ length: position.count }, (_, i) =>
    fenderFlare(position.getX(i) + x, position.getY(i) + y, position.getZ(i) + z, unitArchLoads),
  );
}

function wheelLimits(pos, [x,y,z]) {
  return Float32Array.from({length:pos.count}, (_,i)=>
    wheelTravel(pos.getX(i)+x,pos.getY(i)+y,pos.getZ(i)+z));
}

async function loadBody(spec) {
  const { scene } = await loader.loadAsync(import.meta.env.BASE_URL + "cars/" + spec.key + ".glb");
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const wheel = obj.userData.wheel,
      role = obj.userData.damageRole;
    const key = Number.isInteger(wheel)
      ? (obj.userData.tire ? "tire" : "wheel") + wheel
      : role === "glass" || role === "mechanical" || role === "structure"
        ? role
      : obj.userData.chassis
        ? "chassis"
        : obj.userData.panel || "body";
    if (!buckets.has(key))
      buckets.set(key, { pieces: [], paint: [], accent: [], count: 0 });
    const group = buckets.get(key),
      mapped = Boolean(obj.material.map),
      g = obj.geometry.index
        ? obj.geometry.toNonIndexed()
        : obj.geometry.clone();
    if (group.hasMap !== undefined && group.hasMap !== mapped)
      throw new Error(`Vehicle group ${key} mixes textured and untextured meshes`);
    group.hasMap = mapped;
    if (mapped) {
      if (group.texture && group.texture !== obj.material.map)
        throw new Error(`Vehicle group ${key} uses multiple textures`);
      if (group.sourceMaterial && group.sourceMaterial !== obj.material)
        throw new Error(`Vehicle group ${key} uses multiple textured materials`);
      group.texture = obj.material.map;
      group.sourceMaterial = obj.material;
      if (!group.material) {
        group.material = obj.material.clone();
        group.material.vertexColors = true;
      }
    }
    g.applyMatrix4(obj.matrixWorld);
    const uvNames = new Set();
    if (mapped) for (const value of Object.values(obj.material)) if (value?.isTexture) {
      const uvName = value.channel ? `uv${value.channel}` : "uv";
      if (!g.attributes[uvName]) throw new Error(`Vehicle group ${key} is missing ${uvName}`);
      uvNames.add(uvName);
    }
    const authoredColor = mapped ? g.attributes.color : null;
    for (const attr of Object.keys(g.attributes))
      if (!["position", "normal"].includes(attr) && !uvNames.has(attr)) g.deleteAttribute(attr);
    if (role === "mechanical") {
      // One frame anchor per authored component keeps it from stretching like
      // sheet metal. The anchor is transformed with the source geometry.
      g.computeBoundingBox();
      const anchor = g.boundingBox.getCenter(new T.Vector3()),
        anchors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < anchors.length; i += 3) anchor.toArray(anchors, i);
      g.setAttribute("mechanicalAnchor", new T.BufferAttribute(anchors, 3));
    }
    const count = g.attributes.position.count,
      name = obj.material.name.split(".")[0];
    if (!mapped && (key === "doorL" || key === "doorR") && /^Door_race_skin(?:[._]?\d+)?$/.test(obj.name))
      group.doorSkin = [group.count, count];
    const rgb = new T.Color(mapped ? "#ffffff" : styles[name] || "#555555"),
      colorSize = mapped ? 4 : 3,
      colors = new Float32Array(count * colorSize);
    for (let i = 0; i < count; i++) {
      if (authoredColor) {
        colors[i * colorSize] = authoredColor.getX(i);
        colors[i * colorSize + 1] = authoredColor.getY(i);
        colors[i * colorSize + 2] = authoredColor.getZ(i);
        colors[i * colorSize + 3] = authoredColor.itemSize > 3 ? authoredColor.getW(i) : 1;
      } else {
        rgb.toArray(colors, i * colorSize);
        if (mapped) colors[i * colorSize + 3] = 1;
      }
    }
    g.setAttribute("color", new T.BufferAttribute(colors, colorSize));
    if (!mapped && name === "TeamPaint") group.paint.push([group.count, count]);
    if (!mapped && name === "Accent") group.accent.push([group.count, count]);
    group.count += count;
    group.pieces.push(g);
  });
  const parts = new Map();
  for (const [key, b] of buckets) {
    const g = mergeGeometries(b.pieces);
    b.pieces.forEach((p) => p.dispose());
    const wheel = key.startsWith("wheel"),
      tire = key.startsWith("tire"),
      index = wheel || tire ? Number(key.at(-1)) : 0;
    const center = panelSpecs[key]?.center || [0, 0, 0];
    const deformable = !wheel && !tire;
    const pos = g.attributes.position,
      weights = new Float32Array(deformable ? pos.count * 8 : 0),
      nodes = new Uint8Array(weights.length);
    if (deformable)
      for (let i = 0; i < pos.count; i++) {
        const anchor = g.attributes.mechanicalAnchor || pos;
        skinWeights(anchor.getX(i), anchor.getY(i), anchor.getZ(i)).forEach(
          ([id, w], j) => {
            nodes[i * 8 + j] = id;
            weights[i * 8 + j] = w;
          },
        );
      }
    g.deleteAttribute("mechanicalAnchor");
    g.translate(-center[0], -center[1], -center[2]);
    const arch = deformable ? archWeights(pos, center) : null;
    parts.set(key, {
      g,
      wheel,
      tire,
      index,
      center,
      weights,
      nodes,
      arch,
      limits: deformable ? wheelLimits(pos,center) : null,
      paint: b.paint,
      lengths: deformable && (b.paint.length || b.accent.length)
        ? Float32Array.from({ length: pos.count / 3 }, (_, i) => edgeSum(pos.array, 9 * i))
        : null,
      accent: b.accent,
      material: b.material,
      doorSkin: b.doorSkin,
    });
  }
  return parts;
}
export const loadBodies = () => Promise.all(carspecs.map(loadBody));

function markings(spec, number, accent) {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext("2d");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.transform(1, 0, -0.15, 1, 22, 0);
  ctx.font = 'italic 900 209px "Barlow Condensed",Impact,sans-serif';
  ctx.lineWidth = 18;
  ctx.strokeStyle = "#1a2123";
  ctx.strokeText(number, 270, 119);
  ctx.fillStyle = "#fffae9";
  ctx.fillText(number, 270, 119);
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.fillRect(594, 63, 47, 13);
  ctx.fillRect(580, 85, 47, 13);
  ctx.fillStyle = "#fcf7e5";
  ctx.font = 'italic 800 72px "Barlow Condensed",Impact,sans-serif';
  ctx.fillText(spec.make.toUpperCase(), 792, 92);
  ctx.font = '600 25px "IBM Plex Mono",monospace';
  ctx.fillText("MOTORSPORT", 797, 149);
  ctx.font = 'italic 800 94px "Barlow Condensed",Impact,sans-serif';
  ctx.fillText(spec.make.toUpperCase(), 512, 336);
  ctx.font = '600 31px "IBM Plex Mono",monospace';
  ctx.fillText("C O M P E T I T I O N", 512, 402);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const doorCanvas = document.createElement("canvas");
  doorCanvas.width = cv.width;
  doorCanvas.height = 256;
  // Crop the door artwork onto its own transparent atlas. UVs beyond the
  // artwork then clamp to transparent pixels rather than sampling the hood.
  doorCanvas.getContext("2d").drawImage(cv, 0, 0, cv.width, 236, 0, 0, cv.width, 236);
  const doorTex = new T.CanvasTexture(doorCanvas);
  doorTex.colorSpace = tex.colorSpace;
  doorTex.anisotropy = tex.anisotropy;
  const verts = [],
    uvs = [];
  function quad(points, uv) {
    const [l, b, r, t] = uv,
      coords = [
        [l, b],
        [r, b],
        [r, t],
        [l, t],
      ];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      verts.push(...points[i]);
      uvs.push(...coords[i]);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 1.04,
      start = side * 0.76,
      end = -side * 0.74;
    quad(
      [
        [x, 0.28, start],
        [x, 0.28, end],
        [x, 0.77, end],
        [x, 0.77, start],
      ],
      [0, 0.54, 1, 1],
    );
  }
  const roof = spec.roof + 0.011,
    z = spec.roofZ;
  quad(
    [
      [0.58, roof, z - 0.34],
      [-0.58, roof, z - 0.34],
      [-0.58, roof, z + 0.34],
      [0.58, roof, z + 0.34],
    ],
    [0.07, 0.55, 0.44, 1],
  );
  const hh = spec.key === "hauler" ? 1.07 : spec.key === "vector" ? 0.98 : 0.92;
  // Additional longitudinal segments let the marking follow the hood crease.
  for (let i = 0; i < 4; i++) {
    const a=i/4,b=(i+1)/4,
      za=1.86-.79*a,zb=1.86-.79*b,
      ya=hh-.019+.039*a,yb=hh-.019+.039*b;
    quad([[-.57,ya,za],[.57,ya,za],[.57,yb,zb],[-.57,yb,zb]],
      [.18,.1+.39*a,.82,.1+.39*b]);
  }
  const tail = spec.key === "hauler" ? -2.5 : -2.38;
  const deck =
    spec.key === "hauler" ? 0.99 : spec.key === "vector" ? 0.9 : 0.84;
  quad(
    [
      [0.42, deck - 0.269, tail],
      [-0.42, deck - 0.269, tail],
      [-0.42, deck - 0.105, tail],
      [0.42, deck - 0.105, tail],
    ],
    [0.24, 0.25, 0.76, 0.46],
  );
  quad(
    [
      [-0.55, 0.34, tail],
      [-0.92, 0.34, tail],
      [-0.92, 0.55, tail],
      [-0.55, 0.55, tail],
    ],
    [0.07, 0.56, 0.44, 0.96],
  );
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const mat = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.14,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const doorMat = mat.clone();
  doorMat.map = doorTex;
  doorMat.polygonOffset = true;
  doorMat.polygonOffsetFactor = -1;
  doorMat.polygonOffsetUnits = -1;
  // Keep each decal on its own parent when a door or bumper tears away.
  const pieces = new Map();
  for (const [key, first, count] of [
    ["doorR", 0, 6],
    ["doorL", 6, 6],
    ["body", 12, 6],
    ["hood", 18, 24],
    ["tail", 42, 12],
  ]) {
    const center = panelSpecs[key]?.center || [0, 0, 0],
      geometry = new T.BufferGeometry();
    for (const attr of ["position", "uv"]) {
      const a = g.attributes[attr];
      geometry.setAttribute(
        attr,
        new T.BufferAttribute(
          a.array.slice(first * a.itemSize, (first + count) * a.itemSize),
          a.itemSize,
        ),
      );
    }
    geometry.translate(-center[0], -center[1], -center[2]);
    pieces.set(key, new T.Mesh(geometry, mat));
  }
  g.dispose();
  return { pieces, mat, doorMat };
}

function doorSkinDecal(position, part, material) {
  const [first, count] = part.doorSkin;
  const side = Math.sign(part.center[0]);
  const start = side * 0.76, end = -side * 0.74;
  const uv = new Float32Array(position.count * 2);
  for (let i = first; i < first + count; i++) {
    const y = position.getY(i) + part.center[1];
    const z = position.getZ(i) + part.center[2];
    uv[2 * i] = (z - start) / (end - start);
    uv[2 * i + 1] = 1 - (0.77 - y) / 0.49 * (0.46 * 512 / 256);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  geometry.setDrawRange(first, count);
  const decal = new T.Mesh(geometry, material);
  decal.name = "door-skin-decal";
  return decal;
}
// Shared streaks of transferred rubber, scraped paint and exposed primer.
let scuffMaterial;
function paintRub() {
  if (scuffMaterial) return scuffMaterial;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  for (let i = 0; i < 32; i++) {
    const x = 5 + (i * 53) % 131, y = 8 + (i * 17) % 48;
    ctx.fillStyle = ["#29272cc0", "#cebfaeaa", "#535154bd", "#ede5dcaa"][i % 4];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 50 + (i * 31) % 65, y - 5);
    ctx.lineTo(x + 17, y + 1 + i % 4);
    ctx.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  scuffMaterial = new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    side: T.DoubleSide, forceSinglePass: true,
  });
  return scuffMaterial;
}

// Reuse the painted triangles' live positions. Limit the draw to triangles
// crossing the contact patch, even on a coarse door with widely spaced vertices.
function addRub(surface, mark) {
  const {key, base, mesh, scuff} = surface;
  const [cx, cy, cz] = panelSpecs[key]?.center ?? [0, 0, 0];
  const {x, z, side, width, strength} = mark;
  const indices = [];
  for (let i = 0; i < scuff.length; i += 3) {
    if (!scuff[i]) continue;
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity, depth = Infinity;
    for (let j = i * 3; j < i * 3 + 9; j += 3) {
      const dx = base[j] + cx - x, dz = base[j+2] + cz - z;
      const u = side ? dz : dx, h = base[j+1] + cy;
      left = Math.min(left, u);
      right = Math.max(right, u);
      low = Math.min(low, h);
      high = Math.max(high, h);
      depth = Math.min(depth, Math.abs(side ? dx : dz));
    }
    if (depth < .26 && left < width/2 && right > -width/2 && low < .65 && high > .43)
      indices.push(i, i+1, i+2);
  }
  if (!indices.length) return;
  const geometry = new T.BufferGeometry();
  const uv = new T.BufferAttribute(new Float32Array(scuff.length * 2), 2);
  const color = new T.Uint8BufferAttribute(new Uint8Array(scuff.length * 4), 4, true);
  for (const i of indices) {
    const u = side ? base[i*3+2]+cz-z : base[i*3]+cx-x;
    uv.setXY(i, .5 + u/width, .5 + (base[i*3+1]+cy-.54)/.22);
    color.setXYZW(i, 1, 1, 1, strength);
  }
  geometry.setIndex(indices);
  geometry.setAttribute("position", mesh.geometry.attributes.position);
  geometry.setAttribute("uv", uv);
  geometry.setAttribute("color", color);
  const patch = new T.Mesh(geometry, paintRub());
  patch.name = "paint-rub";
  patch.renderOrder = 1;
  mesh.add(patch);
  return geometry;
}

// A triangle's summed squared edge lengths are invariant under rigid motion.
// Measure local strain on the unindexed paint faces, including folded panels.
function edgeSum(p, k) {
  let total = 0;
  for (let i = k; i < k + 3; i++) {
    const a = p[i] - p[i + 3], b = p[i + 3] - p[i + 6];
    total += a * a + b * b + (a + b) * (a + b);
  }
  return total;
}

export function makeVehicle(library, spec, color, number, accent) {
  const root = new T.Group(),
    wheels = [],
    panels = new Map(),
    surfaces = [],
    doorDecals = [],
    hasStructure = library[carspecs.indexOf(spec)].has("structure");
  const decals = markings(spec, number, accent);
  for (const [key, part] of library[carspecs.indexOf(spec)]) {
    const pivot = new T.Group();
    pivot.name = key;
    pivot.position.fromArray(part.center);
    root.add(pivot);
    if (part.wheel || part.tire) {
      pivot.add(new T.Mesh(part.g, part.material || finish));
      if (part.wheel) wheels[part.index] = pivot;
      panels.set(key, pivot);
      continue;
    }
    const g = part.g.clone(),
      colors = g.attributes.color;
    for (const [ranges, hex] of [
      [part.paint, color],
      [part.accent, accent],
    ]) {
      const tint = new T.Color(hex);
      for (const [start, n] of ranges)
        for (let i = start; i < start + n; i++)
          colors.setXYZ(i, tint.r, tint.g, tint.b);
    }
    const mesh = new T.Mesh(g, part.material || finish);
    pivot.add(mesh);
    const scuff = new Uint8Array(colors.count);
    for (const [start, n] of [...part.paint, ...part.accent])
      scuff.fill(1, start, start + n);
    surfaces.push({
      key,
      g,
      mesh,
      scuff,
      base: part.g.attributes.position.array,
      weights: part.weights,
      nodes: part.nodes,
      arch: part.arch,
      limits: part.limits,
      lengths: part.lengths,
      paint: part.lengths ? colors.array.slice() : null,
    });
    if (!["body", "chassis", "glass", "mechanical", "structure"].includes(key)) panels.set(key, pivot);
    const decal = part.material || (key === "body" && hasStructure) ? null : decals.pieces.get(key === "structure" ? "body" : key);
    if (decal && part.doorSkin) {
      const skinDecal = doorSkinDecal(g.attributes.position, part, decals.doorMat);
      pivot.add(skinDecal);
      doorDecals.push(skinDecal.geometry);
      decal.geometry.dispose();
    } else if (decal) {
      pivot.add(decal);
      const pos = decal.geometry.attributes.position,
        weights = new Float32Array(pos.count * 8),
        nodes = new Uint8Array(weights.length);
      for (let i = 0; i < pos.count; i++)
        skinWeights(
          pos.getX(i) + part.center[0],
          pos.getY(i) + part.center[1],
          pos.getZ(i) + part.center[2],
        ).forEach(([n, w], j) => {
          nodes[i * 8 + j] = n;
          weights[i * 8 + j] = w;
        });
      surfaces.push({
        key,
        g: decal.geometry,
        base: pos.array.slice(),
        weights,
        nodes,
        arch: archWeights(pos, part.center),
        limits: wheelLimits(pos,part.center),
      });
    }
  }
  root.userData.wheels = wheels;
  root.userData.panels = panels;
  wheels.forEach((wheel, i) => {
    const tire = panels.get("tire" + i);
    wheel.add(tire);
    tire.position.set(0, 0, 0);
  });
  let frameRevision = 0;
  let revision = 0,
    peak = 0;
  root.userData.measureDent = () => peak;
  const rubs = [];
  let appliedMarks = 0;
  root.userData.updateScuffs = (marks) => {
    while (appliedMarks < marks.length) {
      const mark = marks[appliedMarks++];
      for (const surface of surfaces) {
        if (!surface.mesh || mark.missing.has(surface.key) || surface.mesh.parent.parent !== root) continue;
        const patch = addRub(surface, mark);
        if (patch) rubs.push(patch);
      }
    }
  };
  const mountedFatigue = {};
  root.userData.updatePanelMounts = (car) => {
    for (const key in car.panelLoad) {
      const panel = panels.get(key);
      const fatigue = car.panelLoad[key];
      if (!fatigue || !panel || panel.parent !== root || fatigue === mountedFatigue[key]) continue;
      setPanelMountPose(key, fatigue, panel.position, panel.quaternion);
      mountedFatigue[key] = fatigue;
    }
  };
  root.userData.updateWheels = (spin, angle, car) => {
    wheels.forEach((wheel, i) => {
      if (wheel.parent !== root) return;
      const t = car.tires[i],
        key = "wheel" + i;
      const bend = Math.min(0.2, (car.panelLoad[key] || 0) * 0.24);
      wheel.position.fromArray(panelSpecs[key].center);
      wheel.position.x += t.mount[0];
      wheel.position.z += t.mount[2];
      wheel.rotation.set(
        spin,
        (i >= 2 ? angle : 0) + Math.sin(spin) * bend,
        (i % 2 ? 1 : -1) * bend,
        "YZX",
      );
      const tire = panels.get("tire" + i);
      if (tire.parent === wheel) {
        const radius = 0.7 + 0.3 * t.pressure;
        tire.scale.set(1 + 0.1 * (1 - t.pressure), radius, radius);
      }
    });
  };
  root.userData.updateDamage = (cage, releasedOffsets) => {
    if (revision === cage.revision) return;
    revision = cage.revision;
    peak = 0;
    const liveMounts = wheelMounts(cage.frameOffset);
    const liveArchLoads = fenderLoads(cage.offset);
    for (const surface of surfaces) {
      const { key, g, base, weights, nodes, arch, paint, mesh } = surface;
      const framePart = key === "chassis" || key === "mechanical" || key === "glass" || key === "structure";
      if (framePart && frameRevision === cage.frameRevision) continue;
      if (key === "glass") {
        // A coarse low-poly failure cue: remove the glazing only once the
        // cabin frame has distorted substantially, not on a rigid translation.
        const frame = cage.frameOffset, origin = 3 * (3 * 2);
        let distortion = 0;
        for (let z = 1; z <= 3; z++) for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) {
          const node = 3 * (x + 3 * (y + 2 * z));
          distortion = Math.max(distortion, Math.hypot(frame[node] - frame[origin], frame[node + 1] - frame[origin + 1], frame[node + 2] - frame[origin + 2]));
        }
        if (distortion > 0.30) mesh.visible = false;
      }
      const released = releasedOffsets?.get(key);
      const mounts = released ? wheelMounts(released.frame) : liveMounts;
      const displacement =
        framePart
          ? cage.frameOffset
          : (released?.shell ?? cage.offset);
      const compression = key === "hood" ? hoodCompression(displacement)
        : key === "tail" ? rearDeckCompression(displacement) : 0;
      if (panels.has(key) && panels.get(key).parent !== root) continue;
      const archLoads = framePart ? null : displacement === cage.offset
        ? liveArchLoads : fenderLoads(displacement);
      const flareActive = archLoads?.some(Boolean);
      const center = panelSpecs[key]?.center;
      const originX = center?.[0] ?? 0, originY = center?.[1] ?? 0, originZ = center?.[2] ?? 0;
      const pos = g.attributes.position.array,
        colors = g.attributes.color?.array;
      for (let i = 0; i < pos.length / 3; i++) {
        let x = 0,
          y = 0,
          z = 0;
        for (let j = i * 8; j < i * 8 + 8; j++) {
          const n = nodes[j],
            w = weights[j];
          x += w * displacement[n];
          y += w * displacement[n + 1];
          z += w * displacement[n + 2];
        }
        const k = i * 3;
        if (flareActive && arch[i])
          x += arch[i] * archLoads[fenderIndex(base[k] + originX, base[k + 2] + originZ)];
        pos[k] = base[k] + x;
        let fold = 0;
        if (compression > 0) {
          const sourceZ = base[k + 2] + originZ;
          fold = key === "hood" ? hoodFold(sourceZ, compression)
            : rearDeckFold(base[k + 1] + originY, sourceZ, compression);
        }
        pos[k + 1] = base[k + 1] + y + fold;
        pos[k + 2] = base[k + 2] + z;
        if (!framePart && surface.limits[i] >= 0) {
          const sx = base[k]+originX, sz = base[k+2]+originZ;
          clearWheel(pos,k,center || zeroCenter,fenderIndex(sx,sz),surface.limits[i],mounts,sx,base[k+1]+originY,sz);
        }
        const dent = Math.max(Math.abs(pos[k]-base[k]), Math.abs(pos[k+1]-base[k+1]), Math.abs(pos[k+2]-base[k+2]));
        peak = Math.max(peak, dent);
      }
      g.attributes.position.needsUpdate = true;
      if (mesh && key !== "mechanical") g.computeVertexNormals();
      if (paint) {
        for (let k = 0; k < pos.length; k += 9) {
          if (!surface.scuff[k / 3]) continue;
          const length = surface.lengths[k / 9];
          if (length < 1e-8) continue;
          const strain = Math.abs(edgeSum(pos, k) / length - 1);
          // Leave gentle bends painted. Only tightly crushed or stretched
          // facets reveal primer. Surface rubs are separate contact decals.
          const wear = Math.min(.42, Math.max(0, strain - .55) * .8);
          for (let j = k; j < k + 9; j++)
            colors[j] = paint[j] + (.21 - paint[j]) * wear;
        }
        g.attributes.color.needsUpdate = true;
      }
    }
    frameRevision = cage.frameRevision;
  };
  root.userData.dispose = () => {
    for (const g of rubs) g.dispose();
    for (const g of doorDecals) g.dispose();
    for (const { g } of surfaces) g.dispose();
    for (const panel of panels.values()) panel.removeFromParent();
    decals.mat.map.dispose();
    decals.mat.dispose();
    decals.doorMat.map.dispose();
    decals.doorMat.dispose();
  };
  return root;
}
