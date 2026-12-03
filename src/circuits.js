import { CatmullRomCurve3, Vector3 } from "three";

import bristol from "./bristol-sections.json" with { type: "json" };

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const wrap = (v, period) => ((v % period) + period) % period;
export const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v));
export const carspecs = [
  {
    key: "kestrel",
    make: "Harrow",
    name: "Kestrel R",
    type: "Muscle coupe",
    strength: "Highest top speed",
    number: 27,
    color: "#fa4b20",
    accent: "#ffeac1",
    power: 10.2,
    grip: 13.3,
    vmax: 78,
    mass: 1510,
    roof: 1.448,
    roofZ: -0.31,
  },
  {
    key: "vector",
    make: "Ardent",
    name: "Vector RS",
    type: "Sport sedan",
    strength: "Highest lateral grip",
    number: 64,
    color: "#38b6ae",
    accent: "#ddff87",
    power: 9.8,
    grip: 14.2,
    vmax: 76,
    mass: 1490,
    roof: 1.579,
    roofZ: -0.28,
  },
  {
    key: "hauler",
    make: "Forge",
    name: "Hauler ST",
    type: "Racing pickup",
    strength: "Best launch · Heaviest chassis",
    number: 81,
    color: "#537fdd",
    accent: "#ffd552",
    power: 10.7,
    grip: 12.8,
    vmax: 74,
    mass: 1610,
    roof: 1.739,
    roofZ: 0,
  },
];

const coursePoints = [
  [0, 12, 0],
  [110, 16, 0],
  [210, 19, 0],
  [245, 18, -14],
  [254, 16, -55],
  [249, 13, -112],
  [264, 10, -143],
  [306, 7, -160],
  [322, 4, -191],
  [303, 2, -220],
  [221, 0, -244],
  [120, -3, -263],
  [62, -5, -281],
  [32, -4, -271],
  [23, -1, -235],
  [0, 3, -211],
  [-35, 4, -210],
  [-65, 3, -234],
  [-79, 2, -276],
  [-106, 1, -295],
  [-150, 0, -293],
  [-189, -2, -260],
  [-195, -2, -210],
  [-179, -1, -177],
  [-139, 1, -151],
  [-119, 2, -124],
  [-126, 3, -90],
  [-155, 4, -63],
  [-205, 5, -45],
  [-247, 7, -24],
  [-258, 8, 8],
  [-234, 9, 33],
  [-192, 10, 34],
  [-140, 10, 11],
  [-91, 10, 0],
];

class Circuit {
  constructor(info, points) {
    Object.assign(this, info);
    if (info.id === "oval") {
      // The first four columns contain position and barriers. Elevations begin at d = -36 m.
      this.points = bristol.map((row) => new Vector3(row[0], row[40], row[1]));
      this.count = this.points.length;
      this.length = this.points.reduce((sum, p, i) => {
        const next = this.points[(i + 1) % this.count];
        return sum + Math.hypot(p.x - next.x, p.z - next.z);
      }, 0);
    } else {
      const curve = new CatmullRomCurve3(
        points.map(([x, y, z]) => new Vector3(x, y, z)),
        true,
        "centripetal",
      );
      curve.arcLengthDivisions = 4096;
      this.length = curve.getLength();
      this.count = Math.ceil(this.length / 2);
      this.points = Array.from({ length: this.count }, (_, i) =>
        curve.getPointAt(i / this.count),
      );
    }
    this.step = this.length / this.count;
    this.samples = this.points.map((p, i) => {
      const prev = this.points[wrap(i - 1, this.count)],
        next = this.points[(i + 1) % this.count];
      const dist = Math.hypot(next.x - prev.x, next.z - prev.z);
      return {
        x: p.x,
        y: p.y,
        z: p.z,
        tx: (next.x - prev.x) / dist,
        tz: (next.z - prev.z) / dist,
        grade: (next.y - prev.y) / dist,
      };
    });
    this.samples.forEach((p, i) => {
      const a = this.samples[wrap(i - 2, this.count)],
        b = this.samples[(i + 2) % this.count];
      p.bend =
        angle(Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz)) /
        (4 * this.step);
      if (this.id === "oval")
        p.bank = Math.atan((bristol[i][41] - bristol[i][39]) / 2);
      else p.bank = clamp(p.bend * 2, -0.075, 0.075);
    });
  }
  wallOffset(s, side) {
    if (this.id !== "oval") return side * (this.width + this.runoff + 0.32);
    const f = wrap(s, this.length) / this.step,
      i = Math.floor(f) % this.count,
      k = side > 0 ? 2 : 3;
    return (
      bristol[i][k] +
      (bristol[(i + 1) % this.count][k] - bristol[i][k]) * (f - Math.floor(f)) +
      side * 0.26
    );
  }
  sample(s, d = 0) {
    const f = wrap(s, this.length) / this.step,
      i = Math.min(this.count - 1, Math.floor(f));
    const a = this.samples[i],
      b = this.samples[(i + 1) % this.count],
      t = f - i;
    const tx = a.tx + (b.tx - a.tx) * t,
      tz = a.tz + (b.tz - a.tz) * t,
      centerBank = a.bank + (b.bank - a.bank) * t;
    let bank = centerBank,
      height = Math.tan(bank) * d;
    if (this.id === "oval") {
      const u = clamp(d + 36, 0, 51.999),
        k = Math.floor(u) + 4;
      const r = bristol[i],
        q = bristol[(i + 1) % this.count];
      const y0 = r[k] + (q[k] - r[k]) * t,
        y1 = r[k + 1] + (q[k + 1] - r[k + 1]) * t;
      height = y0 + (y1 - y0) * (u % 1) - (a.y + (b.y - a.y) * t);
      bank = Math.atan(y1 - y0);
    }
    return {
      x: a.x + (b.x - a.x) * t - tz * d,
      y: a.y + (b.y - a.y) * t + height,
      z: a.z + (b.z - a.z) * t + tx * d,
      tx,
      tz,
      bank,
      bend: a.bend + (b.bend - a.bend) * t,
      grade: a.grade + (b.grade - a.grade) * t,
    };
  }
  project(x, z, last) {
    const center = Math.round(last / this.step);
    let best = Infinity,
      s = last,
      d = 0;
    for (let j = center - 3; j <= center + 3; j++) {
      const i = wrap(j, this.count),
        a = this.samples[i],
        b = this.samples[(i + 1) % this.count];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        den = dx * dx + dz * dz;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / den, 0, 1);
      const ox = x - a.x - dx * t,
        oz = z - a.z - dz * t,
        dist = ox * ox + oz * oz;
      if (dist < best) {
        best = dist;
        s = (j + t) * this.step;
        d = (oz * dx - ox * dz) / Math.sqrt(den);
      }
    }
    return { s, d };
  }
}
export const circuits = [
  new Circuit({
    id: "oval",
    name: "Bristol Motor Speedway",
    short: "Bristol",
    place: "TENNESSEE",
    type: "Banked oval",
    laps: 6,
    width: 6.1,
    runoff: 0.2,
  }),
  new Circuit(
    {
      id: "road",
      name: "Kettle Ridge",
      short: "Kettle Ridge",
      place: "WISCONSIN",
      type: "Road course",
      laps: 2,
      width: 7.3,
      runoff: 5,
    },
    coursePoints,
  ),
];
