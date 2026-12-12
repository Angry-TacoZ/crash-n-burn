import pitWalls from "./bristol-pit-walls.json" with { type: "json" };
import RAPIER from "@dimforge/rapier3d-compat";
import { clamp, wrap, angle, carspecs } from "./circuits.js";
import { panelSpecs, stressPart, struckPanel, shedPanel } from "./panels.js";
import { Cage } from "./softbody.js";
import { newTires, rollTire } from "./tires.js";

import { DebrisContacts, drivingGroups } from "./debris.js";
import { wheelMounts } from "./panel-deformation.js";
export function updateTireMounts(c) {
  const mounts = wheelMounts(c.cage.frameOffset);
  c.tires.forEach((t, i) => { t.mount = mounts[i]; });
}

export const readyPhysics = RAPIER.init();
export const DT = 1 / 60,
  FIELD = 43,
  PLAYER = 12;
const laneOffset = 2.05,
  paceSpeed = 13;
const names =
  "Holt Knox Cruz Park Voss Hale Cole Sato Ives Beck Reed Lowe Nash Vega Moss Lane Hart Gray Rice King Finn West Cook Boyd Fox Ward Bell Hunt Chen Hall Long Moon Ruiz Ford Bird York Wood Dunn Wolf Penn Wade Day Ross".split(
    " ",
  );
const colors = [
  "#e55b2c",
  "#00a994",
  "#ffd147",
  "#e6e2d0",
  "#467ac1",
  "#c03853",
  "#86b442",
  "#f48c22",
  "#91b4cb",
  "#7568ae",
  "#d691a5",
];
const qYaw = (y) => ({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) });
export const neutral = { gas: 0, brake: 0, steer: 0 };
const approach = (a, b, max) => a + clamp(b - a, -max, max);
const AI_STYLES = {
  cautious: {
    name: "cautious",
    vmaxScale: 0.96,
    cornerGrip: 0.66,
    brakeDecel: 12.2,
    followBuffer: 1.28,
    gapMargin: 1.28,
    laneCooldown: 7.5,
    passDelta: 1.0,
    laneRate: 1.85,
    apexFactor: 0.45,
    wanderAmp: 0.16,
    mistakeProb: 0.0014,
  },
  balanced: {
    name: "balanced",
    vmaxScale: 0.99,
    cornerGrip: 0.72,
    brakeDecel: 13.2,
    followBuffer: 1.0,
    gapMargin: 1.0,
    laneCooldown: 5.2,
    passDelta: 0.45,
    laneRate: 2.25,
    apexFactor: 0.72,
    wanderAmp: 0.24,
    mistakeProb: 0.0038,
  },
  aggressive: {
    name: "aggressive",
    vmaxScale: 1.0,
    cornerGrip: 0.78,
    brakeDecel: 14.2,
    followBuffer: 0.8,
    gapMargin: 0.8,
    laneCooldown: 3.2,
    passDelta: 0.2,
    laneRate: 2.75,
    apexFactor: 0.92,
    wanderAmp: 0.3,
    mistakeProb: 0.007,
  },
  erratic: {
    name: "erratic",
    vmaxScale: 0.995,
    cornerGrip: 0.76,
    brakeDecel: 13.0,
    followBuffer: 0.92,
    gapMargin: 0.92,
    laneCooldown: 4.2,
    passDelta: 0.3,
    laneRate: 2.45,
    apexFactor: 0.82,
    wanderAmp: 0.42,
    mistakeProb: 0.02,
  },
};
const pickStyle = (i, seed) => {
  const r = wrap(Math.sin((i * 19.31 + seed * 7.13) * 43.17) * 97, 1);
  if (r < 0.3) return AI_STYLES.cautious;
  if (r < 0.6) return AI_STYLES.balanced;
  if (r < 0.85) return AI_STYLES.aggressive;
  return AI_STYLES.erratic;
};
export function predictedPace(track, s, speed, spec, style = null) {
  const vmaxScale = style?.vmaxScale ?? 0.99,
    cornerGrip = style?.cornerGrip ?? 0.72,
    brakeDecel = style?.brakeDecel ?? 13.2;
  let target = spec.vmax * vmaxScale;
  for (const meters of [0, 12, 26, 45, 70, 104, 145]) {
    const p = track.sample(s + meters);
    const bank = Math.tan(Math.abs(p.bank));
    const capacity = clamp(
      (spec.grip + 1.9 + 9.81 * bank) /
        Math.max(0.47, 1 - (spec.grip / 9.81) * bank),
      5,
      39,
    );
    const limit = Math.sqrt(
      (capacity * cornerGrip) / Math.max(0.0001, Math.abs(p.bend)),
    );
    target = Math.min(
      target,
      Math.sqrt(
        limit * limit + 2 * brakeDecel * Math.max(0, meters - speed * 0.21),
      ),
    );
  }
  return clamp(target, 10, spec.vmax);
}
export class Race {
  constructor(
    track,
    model = 0,
    { reference = false, allAI = false, seed = 19 } = {},
  ) {
    const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 19;
    this.track = track;
    this.reference = reference;
    this.allAI = allAI;
    this.seed = safeSeed;
    let debrisSeed = safeSeed;
    this.debrisRandom = () =>
      (debrisSeed = (Math.imul(1664525, debrisSeed) + 1013904223) >>> 0) /
      4294967296;
    let aiSeed = (safeSeed ^ 0x9e3779b9) >>> 0;
    this.aiRandom = () =>
      (aiSeed = (Math.imul(1664525, aiSeed) + 1013904223) >>> 0) /
      4294967296;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = DT;
    this.events = new RAPIER.EventQueue(true);
    this.debris = [];
    this.byCollider = new Map();
    this.phase = "rolling";
    this.phaseTime = 0;
    this.time = 0;
    this.tick = 0;
    this.checkered = false;
    this.lastYellow = -Infinity;
    this.yellowCount = 0;
    this.contacts = 0;
    this.wallHits = 0;
    this.wallTouches = 0;
    this.passes = 0;
    this.mistakes = 0;
    this.lastHit = 0;
    this.finishers = [];
    this.cars = [];
    this.order = [];
    this.flagHistory = ["rolling"];
    this.makeWalls();
    for (let i = 0; i < FIELD; i++) {
      const spec = carspecs[i === PLAYER ? model : (i + safeSeed) % 3],
        s = -41 - Math.floor(i / 2) * 6.6 - (i % 2) * 0.75,
        d = (i % 2 ? 1 : -1) * laneOffset;
      const p = track.sample(s, d),
        yaw = Math.atan2(p.tx, p.tz);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x, 0, p.z)
          .setRotation(qYaw(yaw))
          .enabledTranslations(true, false, true)
          .enabledRotations(false, true, false)
          .setCanSleep(false)
          .setCcdEnabled(true),
      );
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.roundCuboid(0.94, 0.45, 2.22, 0.09)
          .setCollisionGroups(drivingGroups)
          .setMass(spec.mass)
          .setFriction(0.36)
          .setRestitution(0.12)
          .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(700),
        body,
      );
      const car = {
        i,
        s,
        d,
        x: p.x,
        z: p.z,
        yaw,
        body,
        collider,
        spec,
        speed: paceSpeed,
        forward: paceSpeed,
        steer: 0,
        yawRate: 0,
        wheelSpin: 0,
        wheelAngle: 0,
        rearSlide: 0,
        lostParts: new Set(),
        panelLoad: {},
        tires: newTires(),
        incidentUntil: -1,
        obstructed: 0,
        slip: 0,
        roll: 0,
        pitch: 0,
        frontLoad: 0.51,
        surface: p,
        cage: new Cage(spec.damage),
        lane: d,
        drivingLine: d,
        laneUntil: 0,
        drive: neutral,
        blocked: 0,
        rejoins: 0,
        best: 0,
        lapStart: 0,
        finish: 0,
        finishLap: 0,
        lastContact: -5,
        color:
          i === PLAYER
            ? spec.color
            : colors[(i * 7 + safeSeed) % colors.length],
        number: i === PLAYER ? spec.number : 100 + i,
        name: i === PLAYER ? "YOU" : names[i],
        pace: 0.96 + wrap(Math.sin((i + safeSeed) * 8.47) * 91, 1) * 0.04,
        style: this.reference ? AI_STYLES.balanced : pickStyle(i, safeSeed),
        passes: 0,
        lineBias: 0,
        maxRearSlide: 0,
        mistake: null,
        mistakeCount: 0,
        nextMistake: 6 + wrap(Math.sin((i + safeSeed) * 5.73) * 61, 1) * 8,
      };
      // Unique two-digit numbers within each field.
      if (i !== PLAYER) car.number = (i * 7 + 3) % 97;
      this.cars.push(car);
      this.byCollider.set(collider.handle, car);
    }
    for (const c of this.cars)
      if (c.i !== PLAYER && c.number === this.player.number) c.number = 99;
    this.order = [...this.cars];
    this.setFormation();
  }
  get player() {
    return this.cars[PLAYER];
  }
  makeWalls() {
    const track = this.track,
      segments = Math.ceil(track.length / (track.id === "oval" ? 5 : 7));
    if (track.id === "oval") {
      const vertices = [],
        indices = [];
      for (const [[ax, az], [bx, bz]] of pitWalls) {
        const k = vertices.length / 3;
        vertices.push(ax, -1.6, az, ax, 1.6, az, bx, -1.6, bz, bx, 1.6, bz);
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
      this.world.createCollider(
        RAPIER.ColliderDesc.trimesh(
          new Float32Array(vertices),
          new Uint32Array(indices),
        )
          .setCollisionGroups(drivingGroups)
          .setFriction(0.15),
      );
    }
    for (const side of track.id === "oval" ? [1] : [-1, 1])
      for (let i = 0; i < segments; i++) {
        const sa = (track.length * i) / segments,
          sb = (track.length * (i + 1)) / segments;
        const a = track.sample(sa, track.wallOffset(sa, side)),
          b = track.sample(sb, track.wallOffset(sb, side));
        const dx = b.x - a.x,
          dz = b.z - a.z;
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.26, 1.4, Math.hypot(dx, dz) * 0.5 + 0.12)
            .setTranslation((a.x + b.x) / 2, 0, (a.z + b.z) / 2)
            .setRotation(qYaw(Math.atan2(dx, dz)))
            .setCollisionGroups(drivingGroups)
            .setFriction(0.15),
        );
      }
  }
  setFormation() {
    this.formation = this.order.map((c) => ({ c, s: c.s, d: c.d }));
  }
  flag(next) {
    this.phase = next;
    this.phaseTime = 0;
    this.flagHistory.push(next);
  }
  caution() {
    if (
      this.phase !== "green" ||
      this.time - this.lastYellow < 65 ||
      this.checkered ||
      this.leaderLap >= this.track.laps
    )
      return;
    this.lastYellow = this.time;
    this.yellowCount++;
    this.flag("yellow");
    const leader = this.order[0].s,
      length = this.track.length;
    const stripe = (Math.floor(leader / length) + 1) * length;
    for (const car of this.cars) {
      car.yellowLine =
        stripe - Math.floor(Math.max(0, leader - car.s) / length) * length;
      car.yellowCrossing = null;
    }
  }
  get leaderLap() {
    const leader = this.order[0];
    const distance =
      this.phase === "yellow" && leader?.yellowCrossing != null
        ? leader.yellowLine
        : leader?.s;
    return clamp(
      1 + Math.floor(Math.max(0, distance || 0) / this.track.length),
      1,
      this.track.laps,
    );
  }
  place(c, s, d, speed) {
    const p = this.track.sample(s, d),
      yaw = Math.atan2(p.tx, p.tz);
    c.body.setTranslation({ x: p.x, y: 0, z: p.z }, true);
    c.body.setRotation(qYaw(yaw), true);
    c.body.setLinvel({ x: p.tx * speed, y: 0, z: p.tz * speed }, true);
    c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    Object.assign(c, {
      s,
      d,
      x: p.x,
      z: p.z,
      yaw,
      speed,
      forward: speed,
      surface: p,
      drivingLine: d,
      slip: 0,
      yawRate: 0,
    });
  }
  rejoin(c = this.player) {
    if ((this.phase !== "green" && this.phase !== "yellow") || c.finish)
      return false;
    for (let back = 0; back <= 36; back += 6) {
      const s = c.s - back;
      for (const d of [
        c.d < 0 ? -laneOffset : laneOffset,
        0,
        -laneOffset,
        laneOffset,
      ]) {
        if (
          this.cars.some(
            (o) =>
              o !== c &&
              Math.abs(this.gap(o.s, s)) < 8 &&
              Math.abs(o.d - d) < 2.6,
          )
        )
          continue;
        this.place(c, s, d, Math.max(8, Math.min(15, c.speed)));
        c.blocked = 0;
        c.rejoins++;
        return true;
      }
    }
    return false;
  }
  gap(a, b) {
    return (
      wrap(a - b + this.track.length / 2, this.track.length) -
      this.track.length / 2
    );
  }
  ai(c) {
    // Plan for the weaker axle after a cut or wheel loss. Remaining grip
    // limits corner speed and increases the distance needed to match traffic.
    const style = this.reference ? AI_STYLES.balanced : c.style;
    const tireGrip =
      Math.min(
        c.tires[0].grip + c.tires[1].grip,
        c.tires[2].grip + c.tires[3].grip,
      ) * 0.5;
    const t = this.track,
      now = this.time,
      pace =
        predictedPace(t, c.s, c.speed, c.spec, style) *
        c.pace *
        (1 - 0.33 * c.cage.damage) *
        Math.sqrt(tireGrip);
    if (c.mistake && now >= c.mistake.until) c.mistake = null;
    let limit = pace,
      front = null,
      closest = 95;
    for (const other of this.cars) {
      if (c === other) continue;
      const gap = this.gap(other.s, c.s);
      if (
        gap > 0 &&
        gap < closest &&
        (Math.abs(other.d - c.lane) < 2.4 || Math.abs(other.d - c.d) < 2.25)
      ) {
        front = other;
        closest = gap;
      }
    }
    const brakingGap = front
      ? Math.max(
          0,
          (c.speed ** 2 - Math.max(0, front.forward) ** 2) / (22 * tireGrip),
        )
      : 0;
    if (
      front &&
      closest < (14 + c.speed * 0.28) * style.followBuffer + brakingGap
    ) {
      if (
        !this.reference &&
        now >= c.laneUntil &&
        front.forward < pace - style.passDelta
      ) {
        const outer = Math.min(4.35, t.width - 2.6);
        const lanes = (
          t.id === "oval"
            ? [-3.25, 0, 3.25]
            : [-outer, -laneOffset, laneOffset, outer]
        )
          .filter(
            (d) => Math.abs(d - c.lane) > 2.4 && Math.abs(d - c.lane) < 6.8,
          )
          .sort((a, b) => Math.abs(a - c.d) - Math.abs(b - c.d));
        const backClear = (8 + c.speed * 0.08) * style.gapMargin,
          frontClear = (12 + c.speed * 0.26) * style.gapMargin;
        const safe = lanes.find(
          (d) =>
            !this.cars.some(
              (o) =>
                o !== c &&
                (Math.abs(o.d - d) < 2.35 ||
                  Math.abs(o.lane - d) < 2.35 ||
                  Math.abs(o.drivingLine - d) < 2.35) &&
                this.gap(o.s, c.s) > -backClear &&
                this.gap(o.s, c.s) < frontClear,
            ),
        );
        if (safe !== undefined) {
          c.lane = safe;
          c.laneUntil = now + style.laneCooldown;
          c.passes++;
          this.passes++;
        }
      }
      if (Math.abs(front.d - c.lane) < 2.4 || Math.abs(front.d - c.d) < 2.2) {
        const gap = Math.max(
            0,
            closest -
              6.6 * style.followBuffer -
              Math.max(0, c.speed - front.forward) * (0.22 * style.followBuffer),
          ),
          leadSpeed = Math.max(0, front.forward);
        limit = Math.min(
          limit,
          leadSpeed + gap * 1.1,
          Math.sqrt(leadSpeed ** 2 + 2 * 10 * gap),
        );
      }
    }
    const activeMistakes = this.cars.reduce(
      (n, o) => n + (o.mistake && o.mistake.until > now ? 1 : 0),
      0,
    );
    const packSide = this.cars.some(
      (o) =>
        o !== c &&
        Math.abs(o.d - c.d) < 4.2 &&
        this.gap(o.s, c.s) > -7 &&
        this.gap(o.s, c.s) < 9,
    );
    if (
      !this.reference &&
      (this.phase === "green" ||
        (this.phase === "yellow" && c.yellowCrossing === null)) &&
      now >= c.nextMistake &&
      !c.mistake &&
      !packSide &&
      c.forward > 18 &&
      c.cage.damage <= 0.55 &&
      activeMistakes < 2 &&
      this.aiRandom() < style.mistakeProb
    ) {
      const r = this.aiRandom();
      const ahead = t.sample(c.s + 28);
      let m;
      if (Math.abs(ahead.bend) > 0.0035) {
        const sign = ahead.bend >= 0 ? 1 : -1;
        m = {
          type: "lateBrake",
          until: now + 0.65 + r * 0.35,
          paceBoost: 1.09 + r * 0.04,
          laneDrift: sign * (0.9 + r * 0.5),
        };
      } else if (Math.abs(c.steer) > 0.22 || Math.abs(c.surface.bend) > 0.0025) {
        const sign = this.aiRandom() < 0.5 ? -1 : 1;
        m = {
          type: "loose",
          until: now + 0.4 + r * 0.3,
          steerBias: sign * (0.16 + r * 0.1),
          gasFloor: 0.7,
        };
      } else {
        const sign = this.aiRandom() < 0.5 ? -1 : 1;
        m = {
          type: "wander",
          until: now + 0.8 + r * 0.45,
          laneDrift: sign * (0.7 + r * 0.4),
          paceScale: 0.9 + r * 0.04,
        };
      }
      c.mistake = m;
      c.nextMistake = m.until + 12 + this.aiRandom() * 10;
      c.mistakeCount++;
      this.mistakes++;
    }
    c.targetPace = limit;
  }
  autoDrive(c) {
    const style = this.reference ? AI_STYLES.balanced : c.style;
    if (c.mistake && this.time >= c.mistake.until) c.mistake = null;
    if (c.targetPace === undefined || (this.tick + c.i) % 6 === 0) this.ai(c);
    const t = this.track;
    let targetBias = 0;
    if (!this.reference && this.phase === "green") {
      const nearTraffic = this.cars.some(
        (o) =>
          o !== c &&
          Math.abs(o.d - c.d) < 5.0 &&
          this.gap(o.s, c.s) > -14 &&
          this.gap(o.s, c.s) < 22,
      );
      if (!nearTraffic) {
        const bendApex = t.sample(c.s + 24).bend;
        const apexPull =
          Math.abs(bendApex) > 0.0022
            ? -Math.sign(bendApex) *
              Math.min(1.8, Math.abs(bendApex) * 145) *
              style.apexFactor
            : 0;
        const weave = Math.sin(c.s * 0.022 + c.i * 1.7) * style.wanderAmp;
        targetBias = apexPull + weave;
      }
    }
    c.lineBias = approach(c.lineBias, targetBias, DT * 2.5);
    const laneGoal = clamp(
      c.lane + c.lineBias + (c.mistake?.laneDrift || 0),
      -t.width + 1.85,
      t.width - 1.85,
    );
    c.drivingLine = approach(
      c.drivingLine,
      laneGoal,
      DT * (c.speed < 8 ? 3 : style.laneRate),
    );
    const look = clamp(5 + c.speed * 0.48, 8, 28),
      p = t.sample(c.s + look, c.drivingLine);
    const desired = Math.atan2(p.x - c.x, p.z - c.z);
    const heading = angle(desired - c.yaw);
    const velocity = c.body.linvel();
    const pathHeading =
      c.speed > 5 ? Math.atan2(velocity.x, velocity.z) : c.yaw;
    const curvature = (2 * Math.sin(angle(desired - pathHeading))) / look;
    const wanted = curvature * c.speed;
    const steeringAngle =
      Math.atan(2.91 * curvature) +
      0.11 * (wanted - c.yawRate) +
      0.12 * heading;
    let steer = clamp(-steeringAngle / this.steerLock(c), -1, 1);
    const recovery =
      Math.abs(heading) > 0.45 || Math.abs(c.d) > t.width - 0.85;
    if (recovery || (this.phase === "yellow" && c.yellowCrossing !== null)) {
      c.mistake = null;
    } else if (c.mistake?.steerBias) {
      steer = clamp(steer + c.mistake.steerBias, -1, 1);
    }
    let target = recovery ? Math.min(c.targetPace, 14) : c.targetPace;
    if (!recovery && c.mistake) {
      if (c.mistake.paceBoost)
        target = Math.min(c.spec.vmax, target * c.mistake.paceBoost);
      if (c.mistake.paceScale) target *= c.mistake.paceScale;
    }
    if (this.phase === "yellow" && c.yellowCrossing !== null)
      target = Math.min(target, paceSpeed);
    const diff = target - c.forward;
    const throttleLimit = clamp(
      1 - 0.32 * Math.abs(steer) - 0.6 * c.rearSlide,
      0.35,
      1,
    );
    let gas = clamp(0.52 + diff * 0.48, 0, throttleLimit);
    if (!recovery && c.mistake?.gasFloor) {
      gas = Math.max(gas, Math.min(throttleLimit, c.mistake.gasFloor));
    }
    return {
      steer,
      gas,
      brake: clamp(-diff * 0.28, 0, 1),
    };
  }
  turnRate(c) {
    return (
      Math.min(
        1.55,
        Math.max(0.3, (c.spec.grip + 6.3) / Math.max(8, c.speed)),
      ) * clamp((Math.abs(c.forward) + 0.4) / 6, 0.12, 1)
    );
  }
  steerLock(c) {
    return clamp(
      Math.atan((2.91 * this.turnRate(c)) / Math.max(3, Math.abs(c.forward))) +
        0.052,
      0.065,
      0.54,
    );
  }
  driveCar(c, input) {
    const v = c.body.linvel(),
      sx = Math.sin(c.yaw),
      cz = Math.cos(c.yaw);
    const forward = v.x * sx + v.z * cz,
      lateral = -v.x * cz + v.z * sx;
    c.steer = approach(c.steer, input.steer, DT * (c.i === PLAYER ? 3.8 : 5.2));
    const grass = this.track.id !== "oval" && Math.abs(c.d) > this.track.width;
    const grip = c.spec.grip * (grass ? 0.55 : 1) * (1 - c.cage.damage * 0.22);
    const wheelsLost = [...c.lostParts].filter((k) =>
      k.startsWith("wheel"),
    ).length;
    const power =
      c.spec.power *
      (1 - 0.2 * Math.min(3, wheelsLost)) *
      (1 - c.cage.damage * 0.42);
    const brakingGrip = c.tires.reduce((sum, t) => sum + t.grip, 0) * 0.25;
    const brake =
      brakingGrip *
      input.brake *
      Math.sign(forward) *
      Math.min(19, Math.abs(forward) / DT);
    const acceleration =
      input.gas * power * (1 - clamp(forward / c.spec.vmax, 0, 1) ** 2) -
      brake -
      0.00048 * forward * Math.abs(forward) -
      (grass ? 2.5 : 0.34) *
        Math.min(1, Math.abs(forward)) *
        Math.sign(forward) -
      9.81 * c.surface.grade;
    // Load transfer for a 2.9 m wheelbase and a 0.52 m centre-of-gravity height.
    // A loaded front axle turns in more readily; combined braking and cornering share grip.
    const loadGoal = clamp(
      0.51 - (acceleration * 0.52) / (2.9 * 9.81),
      0.31,
      0.78,
    );
    c.frontLoad += (loadGoal - c.frontLoad) * DT * 8;
    // Tire impulses act at the axle contact patches. Rapier integrates mass and yaw inertia,
    // including the angular momentum left by an off-centre collision on the previous step.
    const vLong = Math.max(3, Math.abs(forward)),
      yawRate = c.body.angvel().y;
    const bank =
      Math.tan(c.surface.bank) *
      Math.cos(c.yaw - Math.atan2(c.surface.tx, c.surface.tz));
    const capacity = (direction) =>
      clamp(
        (grip + 1.9 + 9.81 * bank * direction) /
          Math.max(0.47, 1 - (grip / 9.81) * bank * direction),
        5,
        39,
      );
    const lock = this.steerLock(c);
    c.wheelAngle = -c.steer * lock;
    const frontSkew = Math.atan2(
      c.tires[3].mount[2] - c.tires[2].mount[2],
      1.88,
    );
    const rearSkew = Math.atan2(
      c.tires[1].mount[2] - c.tires[0].mount[2],
      1.88,
    );
    const frontSlip =
      Math.atan2(-lateral + 1.43 * yawRate, vLong) -
      (c.wheelAngle + frontSkew) * Math.sign(forward);
    const rearSlip =
      Math.atan2(-lateral - 1.48 * yawRate, vLong) -
      rearSkew * Math.sign(forward);
    for (let i = 0; i < 4; i++) {
      const t = c.tires[i],
        front = i >= 2;
      if (c.lostParts.has("wheel" + i) || c.lostParts.has("tire" + i)) {
        t.grip = 0.12;
        t.skid = 0;
        continue;
      }
      const side = i % 2 ? 1 : -1;
      const load = clamp(
        (front ? c.frontLoad : 1 - c.frontLoad) * 2 -
          side * clamp(yawRate * forward * 0.025, -0.32, 0.32),
        0.35,
        1.7,
      );
      const lockSlip =
        Math.max(0, input.brake - 0.82) * Math.max(0, 1.25 - load) * 2;
      rollTire(
        t,
        Math.hypot(forward, lateral) * DT,
        Math.hypot(front ? frontSlip : rearSlip, lockSlip),
        load,
        input.brake,
        DT,
      );
      if (grass) t.skid = 0;
    }
    const overload = clamp((Math.abs(rearSlip) - 0.18) / 0.3, 0, 1);
    c.rearSlide = approach(
      c.rearSlide,
      overload,
      DT * (overload > c.rearSlide ? 7 : 1.25),
    );
    c.maxRearSlide = Math.max(c.maxRearSlide || 0, c.rearSlide);
    const tire = (slip, load, factor, stiffness) =>
      capacity(-Math.sign(slip)) * load * factor * Math.tanh(-slip * stiffness);
    // Lateral capacity grows sublinearly with axle load. Keep a rear grip reserve
    // during normal turn-in while retaining the sliding branch for large slip angles.
    const lateralFrontLoad = 0.485 + (c.frontLoad - 0.51) * 0.16;
    const front = tire(
      frontSlip,
      lateralFrontLoad,
      (c.tires[2].grip + c.tires[3].grip) * 0.5 * (1 - 0.24 * input.brake),
      12,
    );
    const rear = tire(
      rearSlip,
      1 - lateralFrontLoad,
      (c.tires[0].grip + c.tires[1].grip) *
        0.5 *
        (1 - 0.48 * c.rearSlide) *
        (1 - 0.09 * input.gas ** 2 - 0.035 * input.brake ** 2),
      16,
    );
    const impulse = c.spec.mass * DT;
    c.body.applyImpulse(
      { x: sx * acceleration * impulse, y: 0, z: cz * acceleration * impulse },
      true,
    );
    for (const [arm, force] of [
      [1.43, front],
      [-1.48, rear],
    ]) {
      c.body.applyImpulseAtPoint(
        { x: cz * force * impulse, y: 0, z: -sx * force * impulse },
        { x: c.x + sx * arm, y: 0, z: c.z + cz * arm },
        true,
      );
    }
    c.incoming = c.body.linvel();
    c.incomingYaw = c.body.angvel().y;
    c.slip = lateral;
    c.roll +=
      (-clamp(yawRate * forward * 0.008, -0.105, 0.105) - c.roll) * DT * 7;
    c.pitch += (clamp(acceleration * 0.004, -0.075, 0.046) - c.pitch) * DT * 6;
    c.yawRate = yawRate;
    c.drive = input;
  }
  contact(a, b) {
    const ca = this.byCollider.get(a),
      cb = this.byCollider.get(b);
    if (!ca && !cb) return;
    const colA = this.world.getCollider(a),
      colB = this.world.getCollider(b);
    this.world.contactPair(colA, colB, (manifold) => {
      if (!manifold.numContacts()) return;
      const count = manifold.numSolverContacts();
      if (!count) return;
      const point = { x: 0, z: 0 };
      for (let i = 0; i < count; i++) {
        const p = manifold.solverContactPoint(i);
        point.x += p.x / count;
        point.z += p.z / count;
      }
      if (!ca || !cb) this.wallTouches++;
      const n = manifold.normal();
      // Solver impulses can propagate through an entire queue. Only the approach
      // speed at this pair of contact patches should crush its sheet metal.
      const normalSpeed = (car) =>
        car
          ? (car.incoming.x + car.incomingYaw * (point.z - car.z)) * n.x +
            (car.incoming.z - car.incomingYaw * (point.x - car.x)) * n.z
          : 0;
      const towardB =
        ((cb?.x ?? point.x) - (ca?.x ?? point.x)) * n.x +
        ((cb?.z ?? point.z) - (ca?.z ?? point.z)) * n.z;
      const closing = Math.sign(towardB) * (normalSpeed(ca) - normalSpeed(cb));
      // A loaded sliding contact can rub paint off below the dent threshold.
      // Keep this independent of impact counters and structural cooldowns.
      const tangent = (car) => car
        ? (car.incoming.x + car.incomingYaw * (point.z - car.z)) * n.z -
          (car.incoming.z - car.incomingYaw * (point.x - car.x)) * n.x
        : 0;
      const slip = Math.abs(tangent(ca) - tangent(cb));
      const impact = closing >= 0.7;
      if (!impact && (closing < -0.1 || slip < 1.5)) return;
      if (impact) {
        this.contacts++;
        if (!ca || !cb) this.wallHits++;
      }
      for (const c of [ca, cb]) {
        if (!c) continue;
        const dx = point.x - c.x,
          dz = point.z - c.z,
          cs = Math.cos(c.yaw),
          sn = Math.sin(c.yaw);
        const x = dx * cs - dz * sn,
          z = dx * sn + dz * cs;
        const marks = (c.scuffs ??= []);
        if (marks.length < 6 && !marks.some(m => Math.hypot(m.x-x, m.z-z) < .36)) {
          const side = Math.abs(n.x * cs - n.z * sn) > Math.abs(n.x * sn + n.z * cs);
          marks.push({x, z, side, width: .45 + Math.min(.65, slip * .04),
            strength: Math.min(1, .48 + closing * .11 + slip * .025),
            missing: new Set(c.lostParts)});
        }
        if (!impact) continue;
        const sign = dx * n.x + dz * n.z >= 0 ? -1 : 1;
        const key = struckPanel(x, z);
        if (this.time - (c.hitTimes?.[key] ?? -5) < 0.18) continue;
        (c.hitTimes ??= {})[key] = this.time;
        if (closing > 6) c.incidentUntil = this.time + 3;
        const other = c === ca ? cb : ca;
        const effectiveMass = other
          ? (c.spec.mass * other.spec.mass) / (c.spec.mass + other.spec.mass)
          : c.spec.mass;
        const load = closing * Math.sqrt(effectiveMass / 1510);
        const previousFrame = c.cage.frameRevision;
        c.cage.hit(
          x,
          0.56,
          z,
          sign * (n.x * cs - n.z * sn),
          sign * (n.x * sn + n.z * cs),
          load,
          key.startsWith("door") ? 1.35 : 1.5,
        );
        if (previousFrame !== c.cage.frameRevision) {
          updateTireMounts(c);
        }
        const parts = [key];
        if (key === "nose") parts.push("hood");
        const corner = (z > 0 ? 2 : 0) + (x > 0 ? 1 : 0);
        const wheelKey = "wheel" + corner;
        const [hubX, , hubZ] = panelSpecs[wheelKey].center;
        const wheelLoad =
          load * clamp(1.25 - 0.28 * Math.hypot(x - hubX, z - hubZ), 0, 1);
        if (Math.abs(z) > 0.8 && !c.lostParts.has(wheelKey)) {
          parts.push(wheelKey, "tire" + corner);
          if (wheelLoad > 12 && !c.lostParts.has("tire" + corner))
            c.tires[corner].leak = Math.max(
              c.tires[corner].leak,
              (wheelLoad - 12) * 0.007,
            );
        }
        for (const part of parts) {
          if (c.lostParts.has(part)) continue;
          if (part.startsWith("tire") && c.lostParts.has(wheelKey)) continue;
          if (
            stressPart(
              c,
              part,
              part.startsWith("wheel") || part.startsWith("tire")
                ? wheelLoad
                : load,
            )
          ) {
            c.lostParts.add(part);
            this.debris.push(
              shedPanel(c, part, { x, speed: closing }, this.track),
            );
          }
        }
        if (c.i === PLAYER && closing > 2) {
          this.lastHit = closing;
          c.lastContact = this.time;
        }
      }
    });
  }
  prepareDebris() {
    this.debrisContacts ??= new DebrisContacts(this, pitWalls);
    return this.debrisContacts.prepare(DT);
  }
  stepContacts() {
    const steps = this.debris.length ? this.prepareDebris() : 1;
    this.world.timestep = DT / steps;
    for (let i = 0; i < steps; i++) {
      this.world.step(this.events);
      this.debrisContacts?.finish(DT / steps);
      this.events.drainContactForceEvents((e) =>
        this.contact(e.collider1(), e.collider2()),
      );
    }
    this.world.timestep = DT;
  }
  step(input = neutral) {
    if (this.phase === "finished") return;
    this.tick++;
    this.time += DT;
    this.phaseTime += DT;
    if (this.phase === "rolling" || this.phase === "regroup") {
      const duration = this.phase === "regroup" ? 5 : 3;
      const blend = clamp(this.phaseTime / duration, 0, 1),
        ease = blend * blend * (3 - 2 * blend);
      this.formation.forEach(({ c, s, d }, i) => {
        const distance = s + this.phaseTime * paceSpeed;
        const lane = (i % 2 ? 1 : -1) * laneOffset;
        this.place(c, distance, d + (lane - d) * ease, paceSpeed);
        c.lane = lane;
        c.wheelSpin = (c.wheelSpin + (paceSpeed * DT) / 0.355) % (2 * Math.PI);
        c.wheelAngle = 0;
        c.rearSlide = 0;
        c.tires.forEach((t, i) => {
          if (!c.lostParts.has("wheel" + i) && !c.lostParts.has("tire" + i))
            rollTire(t, paceSpeed * DT, 0, 1, 0, DT);
          t.skid = 0;
        });
        c.cage.step(DT);
      });
      if (this.debris.length) {
        this.prepareDebris();
        this.world.step(this.events);
        this.debrisContacts.finish(DT);
        this.events.drainContactForceEvents(() => {});
      }
      if (this.phaseTime >= duration) {
        if (this.phase === "regroup") this.lastYellow = this.time;
        this.flag("green");
      }
      return;
    }
    for (const c of this.cars) {
      const auto =
        this.allAI ||
        c.i !== PLAYER ||
        c.finish ||
        (this.phase === "yellow" && c.yellowCrossing !== null);
      this.driveCar(c, auto ? this.autoDrive(c) : input);
    }
    this.stepContacts();
    const crossings = [];
    for (const c of this.cars) {
      const old = c.s,
        pos = c.body.translation(),
        rot = c.body.rotation(),
        v = c.body.linvel();
      c.x = pos.x;
      c.z = pos.z;
      c.yaw = 2 * Math.atan2(rot.y, rot.w);
      const nearest = this.track.project(c.x, c.z, old);
      c.s = nearest.s;
      c.d = nearest.d;
      c.surface = this.track.sample(c.s, c.d);

      c.speed = Math.hypot(v.x, v.z);
      c.forward = v.x * Math.sin(c.yaw) + v.z * Math.cos(c.yaw);
      c.wheelSpin = (c.wheelSpin + (c.forward * DT) / 0.355) % (2 * Math.PI);
      c.cage.step(DT);
      if (
        c.s >= 0 &&
        Math.floor(c.s / this.track.length) >
          Math.floor(old / this.track.length)
      ) {
        crossings.push({
          c,
          f:
            (this.track.length * Math.floor(c.s / this.track.length) - old) /
            Math.max(0.0001, c.s - old),
        });
        if (c.lapStart && this.phase === "green") {
          const lap = this.time - c.lapStart;
          if (!c.best || lap < c.best) c.best = lap;
        }
        c.lapStart = this.time;
      }
      if (this.allAI || c.i !== PLAYER) {
        const movingAlong = v.x * c.surface.tx + v.z * c.surface.tz;
        c.blocked =
          movingAlong < 2.5 || Math.abs(c.d) > this.track.width + 2
            ? c.blocked + DT
            : 0;
        if (
          c.blocked > (this.phase === "yellow" ? 7 : 3) &&
          this.time > c.incidentUntil + 1
        )
          this.rejoin(c);
      }
    }
    crossings
      .sort((a, b) => a.f - b.f)
      .forEach(({ c, f }) => {
        if (this.phase === "yellow") {
          if (c.yellowCrossing !== null || c.s < c.yellowLine) return;
          c.yellowCrossing = this.time - DT + DT * f;
        }
        if (
          !c.finish &&
          (this.checkered || c.s >= this.track.length * this.track.laps)
        ) {
          this.checkered = true;
          c.finish = this.finishers.length + 1;
          c.finishLap = Math.floor(c.s / this.track.length);
          c.finishTime = this.time - DT + DT * f;
          this.finishers.push(c);
          if (c.finish === 1) this.flagHistory.push("checkered");
        }
      });
    const scoredDistance = (c) =>
      c.finish
        ? c.finishLap * this.track.length
        : this.phase === "yellow" && c.yellowCrossing !== null
          ? c.yellowLine
          : c.s;
    this.order.sort(
      (a, b) =>
        scoredDistance(b) - scoredDistance(a) ||
        (this.phase === "yellow"
          ? (a.yellowCrossing ?? Infinity) - (b.yellowCrossing ?? Infinity)
          : 0) ||
        (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity),
    );
    this.order.forEach((c, i) => {
      if (c.finish) c.finish = i + 1;
    });
    if (
      this.leaderLap === this.track.laps &&
      !this.flagHistory.includes("white")
    )
      this.flagHistory.push("white");
    if (
      this.phase === "yellow" &&
      this.phaseTime >= 5 &&
      this.cars.every(
        (c) => c.yellowCrossing !== null && c.incidentUntil < this.time,
      )
    ) {
      this.order.sort(
        (a, b) =>
          b.yellowLine - a.yellowLine || a.yellowCrossing - b.yellowCrossing,
      );
      // Stage beyond the stripe, retaining each car's scored lap and crossing order.
      const gridLength = Math.ceil(FIELD / 2) * 6.6;
      this.formation = this.order.map((c, i) => ({
        c,
        s: c.yellowLine + gridLength - Math.floor(i / 2) * 6.6 - (i % 2) * 0.75,
        d: (i % 2 ? 1 : -1) * laneOffset,
      }));
      for (const c of this.cars) {
        c.lapStart = 0;
        c.mistake = null;
      }
      this.debrisContacts?.clear();
      this.debris.length = 0;
      this.flag("regroup");
    }
    for (const c of this.cars) {
      const heading = Math.abs(
        angle(c.yaw - Math.atan2(c.surface.tx, c.surface.tz)),
      );
      const blocking =
        c.incidentUntil > this.time &&
        Math.abs(c.d) < this.track.width - 1.2 &&
        (c.speed < 6 || heading > 0.8);
      c.obstructed = blocking ? c.obstructed + DT : 0;
      if (
        c.obstructed > 1.0 &&
        this.cars.some(
          (o) =>
            o !== c &&
            Math.abs(o.d - c.d) < 2.7 &&
            this.gap(c.s, o.s) > 0 &&
            this.gap(c.s, o.s) < Math.max(12, o.speed * 1.35) &&
            o.forward > 7,
        )
      ) {
        this.caution();
        break;
      }
    }
    if (this.allAI ? this.finishers.length === FIELD : this.player.finish)
      this.flag("finished");
  }
  dispose() {
    this.events.free();
    this.world.free();
  }
}
