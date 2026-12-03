import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function loadBristol(onProgress, signal) {
  const base = import.meta.env.BASE_URL;
  const response = await fetch(
    base + "tracks/bristol.glb",
    signal ? { signal } : undefined,
  );
  if (!response.ok) {
    throw new Error(`Bristol track download failed (HTTP ${response.status})`);
  }
  const total = response.headers.get("content-encoding")
    ? 0
    : Number(response.headers.get("content-length")) || 0;
  let buffer;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let loaded = 0;
    onProgress?.({ phase: "download", loaded: 0, total });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.({ phase: "download", loaded, total });
    }
    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    onProgress?.({ phase: "download", loaded: 0, total });
    buffer = await response.arrayBuffer();
    onProgress?.({
      phase: "download",
      loaded: buffer.byteLength,
      total: total || buffer.byteLength,
    });
  }
  onProgress?.({
    phase: "parse",
    loaded: buffer.byteLength,
    total: total || buffer.byteLength,
  });
  const { scene } = await new GLTFLoader().parseAsync(buffer, base + "tracks/");
  scene.traverse((obj) => {
    if (/^AC_TIME/.test(obj.name) || obj.name === "groove_main")
      obj.visible = false;
    if (!obj.isMesh) return;
    const m = obj.material;
    m.metalness = 0;
    m.roughness = 1;
    if (m.map) m.map.anisotropy = 8;
    if (m.name === "Road-Concrete") m.color.multiplyScalar(0.7);
    if (/CHAIN_LINK|GRDR22|Crowds|LOGO|SIGNHOLDERS|LIGHTFRONT/i.test(m.name)) {
      m.alphaTest = 0.4;
      m.side = T.DoubleSide;
    }
  });
  return scene;
}

const dummy = new T.Object3D(),
  white = new T.Color();
export const sunDirection = new T.Vector3(-0.7, 0.72, -0.53).normalize();
export function lightScene(scene, garage = false) {
  scene.add(new T.HemisphereLight(0xcbdff7, 0x615142, garage ? 0.55 : 1.08));
  const key = new T.DirectionalLight(
    garage ? 0xfff1e3 : 0xffe6c6,
    garage ? 2.7 : 2.95,
  );
  key.position
    .copy(garage ? new T.Vector3(5, 7, 4) : sunDirection)
    .setLength(garage ? 10 : 115);
  key.castShadow = true;
  const extent = garage ? 5 : 45;
  Object.assign(key.shadow.camera, {
    left: -extent,
    right: extent,
    top: extent,
    bottom: -extent,
    near: 0.5,
    far: garage ? 25 : 230,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(garage ? 1024 : 2048, garage ? 1024 : 2048);
  key.shadow.normalBias = 0.035;
  key.shadow.bias = -0.00018;
  scene.add(key, key.target);
  if (garage) {
    const rim = new T.DirectionalLight(0xafdaff, 2.05);
    rim.position.set(-4, 3, -5);
    scene.add(rim);
  }
  return key;
}
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const asphaltCanvas = (rng) => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const ctx = cv.getContext("2d"),
    img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 112 + rng() * 38;
    img.data.set([n, n, n + 2, 255], i);
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = "rgba(25,28,28,.22)";
  ctx.lineWidth = 1;
  for (let j = 0; j < 5; j++) {
    ctx.beginPath();
    ctx.moveTo(j * 74, 0);
    ctx.lineTo(j * 74 + 2, 100);
    ctx.lineTo(j * 74 - 8, 256);
    ctx.stroke();
  }
  const tex = new T.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};
function strip(
  track,
  a,
  b,
  color,
  { height = 0.015, step = 3, map = null, pattern = null } = {},
) {
  const count = Math.ceil(track.length / step),
    pos = [],
    colors = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= count; i++) {
    for (const edge of [a, b]) {
      const s = (i / count) * track.length,
        d = typeof edge === "function" ? edge(s) : edge,
        p = track.sample(s, d);
      pos.push(
        p.x,
        typeof height === "function" ? height(p, d, s) : p.y + height,
        p.z,
      );
      uv.push(d / 7, s / 12);
      const col = new T.Color(pattern ? pattern(i, s) : color);
      colors.push(col.r, col.g, col.b);
    }
    if (i < count) {
      const j = 2 * i;
      idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new T.Mesh(
    g,
    new T.MeshLambertMaterial({ vertexColors: true, map, side: T.DoubleSide }),
  );
}
function boardTexture(label, sub, bg, fg) {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 160;
  const c = cv.getContext("2d");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1024, 160);
  c.fillStyle = fg;
  c.textBaseline = "middle";
  c.textAlign = "center";
  c.font = 'italic 800 95px "Barlow Condensed", Impact';
  c.fillText(label, 512, 62);
  c.font = '600 24px "IBM Plex Mono",monospace';
  c.fillText(sub, 512, 132);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
function banner(scene, p, angle, width, height, texture) {
  const o = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }),
  );
  o.position.set(p.x, p.y, p.z);
  o.rotation.y = angle;
  scene.add(o);
}
export function buildVenue(track) {
  const group = new T.Group(),
    rng = random(1508),
    w = track.width;
  const batches = new Map(),
    geos = {
      box: new T.BoxGeometry(),
      pine: new T.ConeGeometry(1, 1, 8),
      round: new T.IcosahedronGeometry(1, 0),
      pole: new T.CylinderGeometry(1, 1, 1, 7),
    };
  const stamp = (shape, pos, scale, color, yaw = 0) => {
    if (!batches.has(shape)) batches.set(shape, []);
    dummy.position.set(...pos);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(...scale);
    dummy.updateMatrix();
    batches.get(shape).push([dummy.matrix.clone(), color]);
  };
  const along = (s, d, h, dimensions, color, shape = "box") => {
    const p = track.sample(s, d);
    stamp(
      shape,
      [p.x, p.y + h, p.z],
      dimensions,
      color,
      Math.atan2(p.tx, p.tz),
    );
  };
  const tex = asphaltCanvas(rng);
  group.add(
    strip(track, -w, w, "#888b91", {
      map: tex,
      height: 0.03,
    }),
  );
  for (const side of [-1, 1]) {
    group.add(
      strip(track, side * (w - 0.39), side * (w - 0.22), "#f6f1e0", {
        height: 0.06,
      }),
    );
    {
      group.add(
        strip(track, side * w, side * (w + 6), "#98a256", { height: -0.075 }),
      );
      group.add(
        strip(track, side * (w + 6), side * (w + 26), "#7b964f", {
          height: -0.16,
          step: 4,
        }),
      );
      for (let s = 0; s < track.length; s += 2.6) {
        const p = track.sample(s);
        if (p.bend * side < -0.009)
          along(
            s,
            side * (w + 0.36),
            0.009,
            [0.83, 0.11, 2.66],
            Math.floor(s / 2.6) % 2 ? "#f5e9d3" : "#c34934",
          );
      }
    }
  }
  // The checker squares lie across the real timing line.
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 3; j++)
      along(
        (j - 1) * 0.55,
        -w + ((i + 0.5) * 2 * w) / 24,
        0.087,
        [(2 * w) / 24 + 0.012, 0.025, 0.55],
        (i + j) % 2 ? "#25292b" : "#f6f4df",
      );
  const segments = Math.ceil(track.length / 6);
  for (let i = 0; i < segments; i++) {
    const s = ((i + 0.5) * track.length) / segments;
    for (const side of [-1, 1]) {
      const d = side * (w + track.runoff + 0.32),
        p = track.sample(s, d);
      const a = track.sample((i * track.length) / segments, d),
        b = track.sample(((i + 1) * track.length) / segments, d);
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      along(s, d, 0.48, [0.5, 0.96, length + 0.07], "#a7adb0");
      if (side === 1) {
        if (i % 2 === 0)
          along(s, d + side * 0.17, 2.0, [0.075, 3.6, 0.075], "#424d51");
        for (const h of [1.45, 2.25, 3.2])
          along(s, d, h, [0.04, 0.035, length + 0.08], "#738086");
      }
    }
  }
  const nearest = (x, z) => {
    let min = Infinity,
      best = null;
    for (let j = 0; j < track.samples.length; j += 5) {
      const p = track.samples[j],
        dist = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (dist < min) {
        min = dist;
        best = p;
      }
    }
    return { dist: Math.sqrt(min), p: best };
  };
  const terrainHeight = (x, z) => nearest(x, z).p.y - 3.4;
  const terrain = new T.PlaneGeometry(1550, 1550, 95, 95);
  terrain.rotateX(-Math.PI / 2);
  const gp = terrain.attributes.position,
    col = [];
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i),
      z = gp.getZ(i);
    gp.setY(i, terrainHeight(x, z));
    white.set("#8caa60").multiplyScalar(0.89 + rng() * 0.19);
    col.push(white.r, white.g, white.b);
  }
  terrain.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  terrain.computeVertexNormals();
  group.add(
    new T.Mesh(terrain, new T.MeshLambertMaterial({ vertexColors: true })),
  );
  for (let i = 0; i < 1400; i++) {
    const x = (rng() - 0.5) * 980,
      z = (rng() - 0.5) * 870 - 90;
    const near = nearest(x, z);
    if (near.dist < 24) continue;
    const h = 6 + rng() * 13,
      y = terrainHeight(x, z),
      radius = h * (0.18 + rng() * 0.09);
    stamp("box", [x, y + h * 0.26, z], [0.32, h * 0.52, 0.32], "#67543a");
    const crown = ["#506f52", "#396954", "#749052", "#456c4e"][
      Math.floor(rng() * 4)
    ];
    stamp("pine", [x, y + h * 0.54, z], [radius, h * 0.73, radius], crown);
    stamp(
      "pine",
      [x, y + h * 0.77, z],
      [radius * 0.72, h * 0.56, radius * 0.72],
      crown,
    );
  }
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI * 2) / 72,
      r = 640 + rng() * 140;
    stamp(
      "round",
      [r * Math.cos(a), -26, r * Math.sin(a)],
      [92 + rng() * 55, 42 + rng() * 83, 100],
      "#758d88",
    );
  }
  const sign = boardTexture(
    track.name.toUpperCase(),
    "KETTLE RIDGE  /  WISCONSIN",
    "#252d2d",
    "#fff0ce",
  );
  const line = track.sample(0),
    ang = Math.atan2(line.tx, line.tz) + Math.PI;
  for (const d of [-w - 1.6, w + 1.6])
    along(0, d, 3.4, [0.48, 7.4, 0.65], "#525f62");
  along(0, 0, 7.1, [2 * w + 4.4, 1.85, 0.8], "#252d2d");
  banner(
    group,
    {
      x: line.x - line.tx * 0.43,
      y: line.y + 7.13,
      z: line.z - line.tz * 0.43,
    },
    ang,
    12.2,
    1.78,
    sign,
  );
  {
    const signs = ["150", "100", "50"];
    for (const s of [240, 570, 980, 1400])
      for (let i = 0; i < 3; i++) {
        const p = track.sample(s + i * 18, w + 2);
        const tx = boardTexture(signs[i], "BRAKE", "#e8e3cf", "#1d292e");
        banner(
          group,
          { ...p, y: p.y + 1.7 },
          Math.atan2(p.tx, p.tz) + Math.PI,
          3.2,
          1.35,
          tx,
        );
      }
  }
  const material = new T.MeshLambertMaterial();
  for (const [shape, items] of batches) {
    const mesh = new T.InstancedMesh(geos[shape], material, items.length);
    items.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, white.set(color));
    });
    group.add(mesh);
  }
  return group;
}
export function sky(scene) {
  const g = new T.SphereGeometry(1100, 32, 20);
  const m = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { sunDirection: { value: sunDirection } },
    vertexShader:
      "varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 v; uniform vec3 sunDirection;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(v);float h=max(d.y,0.);vec3 sky=mix(vec3(.91,.83,.70),vec3(.15,.42,.67),pow(h,.43));
    vec2 uv=d.xz/max(.05,h+.065)*vec2(2.6,5.5);float n=noise(uv)*.6+noise(uv*2.04)*.29+noise(uv*4.1)*.11;
    sky=mix(sky,vec3(.96,.93,.83),smoothstep(.53,.77,n)*smoothstep(.035,.18,h)*.73);
    float sun=max(dot(d,sunDirection),0.);sky+=vec3(.7,.46,.22)*pow(sun,50.)+vec3(1.6,1.3,.9)*smoothstep(.9995,.9999,sun);gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
    }`,
  });
  scene.add(new T.Mesh(g, m));
}
