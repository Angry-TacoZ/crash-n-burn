import R from "@dimforge/rapier3d-compat";
import { Quaternion, Vector3 } from "three";
import { chassisPose } from "./ground.js";
import { panelSpecs } from "./panels.js";
import { strikeDebris } from "./tires.js";
import panelVertices from "./debris-panels.json" with { type: "json" };
import { skinWeights } from "./softbody.js";
import { hoodCompression, hoodFold, rearDeckCompression, rearDeckFold, fenderLoads, fenderFlare, fenderIndex, clearWheel, wheelTravel, wheelMounts } from "./panel-deformation.js";

// The original driving solver runs in XZ. The same car bodies carry massless
// shapes at their rendered height for contact with fully 3D loose parts.
export const drivingGroups = 0x00010001;
const solidGroups = 0x00040002,
  debrisGroups = 0x00020006;
const axle = new Quaternion().setFromAxisAngle(
  new Vector3(0, 0, 1),
  Math.PI / 2,
);
const yawAxis = new Vector3(0, 1, 0),
  local = new Quaternion(),
  q = new Quaternion(),
  v = new Vector3();

export class DebrisContacts {
  constructor(race, pitWalls) {
    this.race = race;
    this.parts = new Map();
    this.wheels = new Map();
    this.cars = new Map();
    const { track, world } = race,
      verts = [],
      indices = [];
    world.maxCcdSubsteps = 6;
    const row = track.id === "oval" ? 55 : 7;
    for (let i = 0; i < track.count; i++) {
      const s = i * track.step;
      const inner = track.id === "oval" ? -36 : track.wallOffset(s, -1) - 2;
      const outer = track.wallOffset(s, 1) + 2;
      for (let j = 0; j < row; j++) {
        const p = track.sample(s, inner + ((outer - inner) * j) / (row - 1));
        verts.push(p.x, p.y, p.z);
        if (j === row - 1) continue;
        const a = i * row + j,
          b = ((i + 1) % track.count) * row + j;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const wall = (a, b) => {
      const n = verts.length / 3;
      verts.push(
        a.x,
        a.y - 0.4,
        a.z,
        b.x,
        b.y - 0.4,
        b.z,
        a.x,
        a.y + 1.7,
        a.z,
        b.x,
        b.y + 1.7,
        b.z,
      );
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    };
    for (let i = 0; i < track.count; i++)
      for (const side of track.id === "oval" ? [1] : [-1, 1]) {
        const s = i * track.step,
          t = s + track.step;
        wall(
          track.sample(s, track.wallOffset(s, side)),
          track.sample(t, track.wallOffset(t, side)),
        );
      }
    if (track.id === "oval") {
      const onRoad = ([x, z]) => {
        let best = Infinity,
          station = 0;
        track.samples.forEach((p, i) => {
          const d = (p.x - x) ** 2 + (p.z - z) ** 2;
          if (d < best) {
            best = d;
            station = i * track.step;
          }
        });
        const { s, d } = track.project(x, z, station);
        return { x, z, y: track.sample(s, d).y };
      };
      for (const [a, b] of pitWalls) wall(onRoad(a), onRoad(b));
    }
    world.createCollider(
      R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(indices))
        .setFriction(0.78)
        .setCollisionGroups(solidGroups),
    );
  }
  attach(part) {
    const { world } = this.race,
      p = part.position;
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(part.orient)
        .setLinvel(part.velocity.x, part.velocity.y, part.velocity.z)
        .setAngvel(part.spin)
        .setCcdEnabled(true)
        .setSoftCcdPrediction(1.6)
        .setLinearDamping(0.12)
        .setAngularDamping(0.45),
    );
    const wheel = /^(wheel|tire)/.test(part.key);
    let shape;
    if (wheel)
      shape = R.ColliderDesc.cylinder(part.half[0], part.radius).setRotation(
        axle,
      );
    else {
      const donor = this.race.cars[part.car],
        coords = panelVertices[donor.spec.key][part.key];
      const points = new Float32Array(coords.length),
        center = panelSpecs[part.key].center;
      const {shell: offset, frame} = donor.releasedOffsets.get(part.key);
      const mounts = wheelMounts(frame);
      const archLoads = fenderLoads(offset);
      const compression = part.key === "hood" ? hoodCompression(offset)
        : part.key === "tail" ? rearDeckCompression(offset) : 0;
      for (let i = 0; i < coords.length; i += 3) {
        const x = coords[i] / 1000,
          y = coords[i + 1] / 1000,
          z = coords[i + 2] / 1000;
        points.set([x - center[0], y - center[1], z - center[2]], i);
        for (const [n, w] of skinWeights(x, y, z))
          for (let k = 0; k < 3; k++) points[i + k] += w * offset[n + k];
        if (part.key === "hood") points[i + 1] += hoodFold(z, compression);
        if (part.key === "tail") points[i + 1] += rearDeckFold(y, z, compression);
        points[i] += fenderFlare(x, y, z, archLoads);
        const travel = wheelTravel(x,y,z);
        if (travel >= 0) clearWheel(points,i,center,fenderIndex(x,z),travel,mounts,x,y,z);
      }
      shape = R.ColliderDesc.convexHull(points);
    }
    const mass = part.key.startsWith("wheel")
      ? 30
      : part.key.startsWith("tire")
        ? 11
        : part.key === "hood"
          ? 12
          : 18;
    const collider = world.createCollider(
      shape
        .setMass(mass)
        .setFriction(0.68)
        .setRestitution(0.12)
        .setContactSkin(0.012)
        .setCollisionGroups(debrisGroups)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    part.body = body;
    part.collider = collider;
    this.parts.set(collider.handle, part);
  }
  syncCar(car) {
    const { world } = this.race;
    let shapes = this.cars.get(car);
    if (!shapes) {
      const add = (desc) =>
        world.createCollider(
          desc
            .setCollisionGroups(solidGroups)
            .setMass(0)
            .setFriction(0.48)
            .setContactSkin(0.015),
          car.body,
        );
      shapes = [
        add(R.ColliderDesc.roundCuboid(1.02, 0.34, 2.36, 0.025)),
        add(
          R.ColliderDesc.roundCuboid(
            0.86,
            (car.spec.roof - 0.78) / 2,
            1.12,
            0.035,
          ),
        ),
      ];
      for (let i = 0; i < 4; i++) {
        const col = add(R.ColliderDesc.cylinder(0.16, 0.355));
        this.wheels.set(col.handle, { car, i });
        shapes.push(col);
      }
      this.cars.set(car, shapes);
    }
    const pose = chassisPose(this.race.track, car);
    local.setFromAxisAngle(yawAxis, -car.yaw).multiply(pose.rotation);
    for (let j = 0; j < shapes.length; j++) {
      const col = shapes[j];
      if (j < 2) {
        v.set(
          0,
          j === 0 ? 0.46 : (0.78 + car.spec.roof) / 2,
          j === 0 ? 0 : -0.12,
        );
        q.copy(local);
      } else {
        const i = j - 2,
          t = car.tires[i];
        col.setEnabled(!car.lostParts.has("wheel" + i));
        if (!col.isEnabled()) continue;
        v.fromArray(panelSpecs["wheel" + i].center);
        v.x += t.mount[0];
        v.z += t.mount[2];
        const radius = car.lostParts.has("tire" + i)
          ? 0.24
          : 0.355 * (0.7 + 0.3 * t.pressure);
        if (Math.abs(col.radius() - radius) > 0.005) col.setRadius(radius);
        q.setFromAxisAngle(yawAxis, i >= 2 ? car.wheelAngle : 0)
          .premultiply(local)
          .multiply(axle);
      }
      v.applyQuaternion(local);
      v.y += pose.y;
      col.setTranslationWrtParent(v);
      col.setRotationWrtParent(q);
    }
  }
  prepare(dt) {
    const r = this.race;
    let steps = 1;
    for (const part of r.debris) if (!part.body) this.attach(part);
    for (const c of r.cars) {
      let nearby = false;
      const velocity = c.body.linvel();
      for (const p of r.debris) {
        const distance2 = (p.position.x - c.x) ** 2 + (p.position.z - c.z) ** 2;
        if (distance2 > 16 ** 2) continue;
        nearby = true;
        if (distance2 > 6 ** 2) continue;
        // Bound travel across a thin panel during a solver step. CCD handles
        // airborne debris elsewhere without slowing down the entire field.
        const relative = Math.hypot(
          velocity.x - p.velocity.x,
          p.velocity.y,
          velocity.z - p.velocity.z,
        );
        steps = Math.max(
          steps,
          Math.min(40, Math.ceil((relative * dt) / 0.035)),
        );
      }
      if (nearby) this.syncCar(c);
    }
    return steps;
  }
  finish(dt) {
    const r = this.race;
    r.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      const p = this.parts.get(a) ?? this.parts.get(b),
        w = this.wheels.get(a) ?? this.wheels.get(b);
      if (
        !p ||
        !w ||
        (w.car.i === p.car && p.age < 0.65) ||
        w.car.lostParts.has("tire" + w.i)
      )
        return;
      const speed = w.car.incoming ?? w.car.body.linvel();
      strikeDebris(
        w.car.tires[w.i],
        p.key,
        Math.hypot(speed.x - p.velocity.x, speed.z - p.velocity.z),
        r.debrisRandom,
      );
    });
    for (const p of r.debris) {
      if (!p.body) continue;
      p.age += dt;
      p.position.copy(p.body.translation());
      p.orient.copy(p.body.rotation());
      p.velocity.copy(p.body.linvel());
      p.spin.copy(p.body.angvel());
      p.settled = p.body.isSleeping();
    }
  }
  clear() {
    for (const p of this.race.debris) {
      if (p.body) this.race.world.removeRigidBody(p.body);
      p.cleared = true;
    }
    this.parts.clear();
  }
}
