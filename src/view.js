import { chassisPose } from "./ground.js";
import { TireSmoke } from "./smoke.js";
import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { lightScene, buildVenue, sky, sunDirection } from "./scenery.js";
import { makeVehicle } from "./vehicles.js";
import { carspecs, clamp } from "./circuits.js";

function shadowTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const c = cv.getContext("2d");
  const g = c.createRadialGradient(64, 64, 11, 64, 64, 63);
  g.addColorStop(0, "rgba(0,0,0,.84)");
  g.addColorStop(0.57, "rgba(0,0,0,.62)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(cv);
}
const tmp = new T.Vector3(),
  look = new T.Vector3();
const hiddenShadow = new T.Matrix4().makeScale(0, 0, 0);
function vehicleShadows(model) {
  model.traverse((mesh) => {
    if (mesh.isMesh && !mesh.material.transparent)
      mesh.castShadow = mesh.receiveShadow = true;
  });
}
export class View {
  constructor(canvas, library, bristolVenue = null) {
    this.canvas = canvas;
    this.library = library;
    this.bristolVenue = bristolVenue;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.camera = new T.PerspectiveCamera(42, 1, 0.12, 1800);
    this.cameraMode = 0;
    this.orbit = 0.89;
    this.shadow = new T.MeshBasicMaterial({
      map: shadowTexture(),
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.floorShadow = new T.PlaneGeometry(3.5, 6.9);
    this.floorShadow.rotateX(-Math.PI / 2);
    const scene = (this.garage = new T.Scene());
    scene.background = new T.Color("#263235");
    scene.fog = new T.FogExp2("#263235", 0.037);
    lightScene(scene, true);
    const pmrem = new T.PMREMGenerator(this.renderer),
      room = new RoomEnvironment();
    this.reflections = pmrem.fromScene(room, 0.035);
    const outdoors = new T.Scene();
    sky(outdoors);
    this.skyReflections = pmrem.fromScene(outdoors, 0.035, 0.1, 1800);
    outdoors.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    room.dispose();
    pmrem.dispose();
    scene.environment = this.reflections.texture;
    scene.environmentIntensity = 0.72;
    const fixtures = (x, y, z, w, h, d, hex) => {
      const obj = new T.Mesh(
        new T.BoxGeometry(w, h, d),
        new T.MeshStandardMaterial({ color: hex, roughness: 0.65 }),
      );
      obj.position.set(x, y, z);
      if (h < 0.1 && y > 4) {
        obj.material.emissive.set(hex);
        obj.material.emissiveIntensity = 1.6;
      }
      scene.add(obj);
    };
    for (let i = -3; i <= 3; i++) {
      fixtures(i * 4, 2.7, -9, 3.88, 5.4, 0.22, "#414b4c");
      fixtures(-10, 2.7, i * 4, 0.23, 5.4, 3.9, "#414b4c");
      fixtures(i * 4, 2.9, -8.84, 0.15, 5.8, 0.24, "#303a3c");
      fixtures(i * 4, 1.19, -8.84, 3.87, 0.1, 0.09, "#d46637");
      fixtures(i * 4, 4.8, -8.69, 2.8, 0.092, 0.12, "#f7edd8");
      fixtures(-9.84, 1.19, i * 4, 0.09, 0.1, 3.9, "#d46637");
    }
    const floor = new T.Mesh(
      new T.PlaneGeometry(190, 190),
      new T.MeshStandardMaterial({
        color: "#485451",
        roughness: 0.8,
        metalness: 0.23,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.position.y = -0.035;
    scene.add(floor);
    const grid = new T.GridHelper(150, 100, "#5a6761", "#56605c");
    grid.position.y = -0.019;
    grid.material.transparent = true;
    grid.material.opacity = 0.35;
    scene.add(grid);
    const plate = new T.Mesh(
      new T.CylinderGeometry(3.9, 3.94, 0.07, 128),
      new T.MeshStandardMaterial({ color: "#566160", roughness: 0.72 }),
    );
    plate.position.y = -0.032;
    plate.receiveShadow = true;
    scene.add(plate);
    for (const [radius, color] of [
      [3.77, "#96a49d"],
      [3.7, "#808b85"],
    ]) {
      const ring = new T.Mesh(
        new T.RingGeometry(radius, radius + 0.012, 128),
        new T.MeshBasicMaterial({ color }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.005;
      scene.add(ring);
    }
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30,
        tick = new T.Mesh(
          new T.BoxGeometry(0.018, 0.008, i % 5 === 0 ? 0.17 : 0.065),
          new T.MeshBasicMaterial({
            color: i % 5 === 0 ? "#d9b87f" : "#8e9b91",
          }),
        );
      tick.position.set(Math.sin(a) * 3.59, 0.005, Math.cos(a) * 3.59);
      tick.rotation.y = a;
      scene.add(tick);
    }
    const shade = new T.Mesh(this.floorShadow, this.shadow);
    shade.position.y = 0.014;
    scene.add(shade);
    this.venues = new Map();
    this.activeScene = scene;
    this.selectModel(0);
    this.cameraReady = false;
  }
  selectModel(i) {
    if (this.showcar) {
      this.garage.remove(this.showcar);
      this.showcar.userData.dispose();
    }
    const spec = carspecs[i];
    this.showcar = makeVehicle(
      this.library,
      spec,
      spec.color,
      spec.number,
      spec.accent,
    );
    this.garage.add(this.showcar);
    vehicleShadows(this.showcar);
  }
  enter(race) {
    this.leave();
    this.race = race;
    this.looseMeshes = new Map();
    if (!this.venues.has(race.track.id)) {
      const scene = new T.Scene();
      scene.fog = new T.FogExp2("#d4d7c4", 0.0017);
      scene.userData.sun = lightScene(scene);
      sky(scene);
      scene.environment = this.skyReflections.texture;
      scene.environmentIntensity = 0.45;
      const venue =
        race.track.id === "oval" ? this.bristolVenue : buildVenue(race.track);
      venue.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.receiveShadow = true;
        mesh.castShadow =
          race.track.id === "road"
            ? mesh.isInstancedMesh
            : /stands|outerwalls|score_tower|flagstand|garage|pitboxes/i.test(
                mesh.parent.name,
              );
      });
      scene.add(venue);
      this.venues.set(race.track.id, scene);
    }
    this.activeScene = this.venues.get(race.track.id);
    this.models = race.cars.map((c) => {
      const model = makeVehicle(
        this.library,
        c.spec,
        c.color,
        c.number,
        c.spec.accent,
      );
      this.activeScene.add(model);
      vehicleShadows(model);
      return model;
    });
    this.shadows = new T.InstancedMesh(
      this.floorShadow,
      this.shadow,
      race.cars.length,
    );
    this.shadows.frustumCulled = false;
    this.activeScene.add(this.shadows);
    this.smoke = new TireSmoke();
    this.activeScene.add(this.smoke);
    this.cameraReady = false;
    this.cameraMode = 0;
  }
  leave() {
    if (this.models)
      for (const obj of this.models) {
        this.activeScene.remove(obj);
        obj.userData.dispose();
      }
    if (this.shadows) {
      this.smoke.removeFromParent();
      this.smoke.dispose();
      this.activeScene.remove(this.shadows);
      this.shadows.dispose();
    }
    this.race = null;
    this.models = null;
    this.looseMeshes?.clear();
    this.shadows = null;
    this.activeScene = this.garage;
    this.cameraReady = false;
  }
  render(dt = 0.016, back = false) {
    const cv = this.canvas,
      w = cv.clientWidth,
      h = cv.clientHeight;
    if (!w || !h) return;
    if (this.w !== w || this.h !== h) {
      this.w = w;
      this.h = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (!this.race) {
      this.camera.fov = 33;
      const radius = Math.max(6.3, 7.9 / (w / h));
      this.camera.position.set(
        radius * Math.sin(this.orbit),
        2.53,
        radius * Math.cos(this.orbit),
      );
      this.camera.lookAt(0, 0.63, 0);
    } else {
      const r = this.race,
        player = r.player;
      const sun = this.activeScene.userData.sun;
      sun.target.position.set(player.x, player.surface.y, player.z);
      sun.position.copy(sun.target.position).addScaledVector(sunDirection, 115);
      for (const c of r.cars) {
        const obj = this.models[c.i],
          pose = chassisPose(r.track, c);
        obj.position.set(c.x, pose.y, c.z);
        obj.quaternion.copy(pose.rotation);
        obj.updateMatrix();
        obj.userData.updateDamage(c.cage, c.releasedOffsets);
        obj.userData.updatePanelMounts(c);
        if (c.scuffs) obj.userData.updateScuffs(c.scuffs);
        obj.userData.updateWheels(c.wheelSpin, c.wheelAngle, c);
        for (const key of c.lostParts) {
          const mesh = obj.userData.panels.get(key);
          if (mesh?.parent && mesh.parent !== this.activeScene)
            mesh.removeFromParent();
        }
      }
      for (const part of r.debris) {
        const mesh = this.models[part.car].userData.panels.get(part.key);
        if (!mesh) continue;
        if (mesh.parent !== this.activeScene) {
          this.activeScene.add(mesh);
          this.looseMeshes.set(part, mesh);
        }
        mesh.position.copy(part.position);
        mesh.quaternion.copy(part.orient);
      }
      for (const [part, mesh] of this.looseMeshes)
        if (part.cleared) {
          mesh.removeFromParent();
          this.looseMeshes.delete(part);
        }
      const far = this.cameraMode === 1,
        hood = this.cameraMode === 2 && !back;
      const dist = hood ? -0.63 : back ? -6.9 : far ? 12.3 : 6.4,
        height = hood ? 1.8 : far ? 5.6 : 2.9;
      const yaw = player.yaw,
        fx = Math.sin(yaw),
        fz = Math.cos(yaw),
        p = player.surface;
      const target = r.track.sample(player.s + 10);
      tmp.set(
        player.x - fx * dist,
        p.y + height - p.grade * dist,
        player.z - fz * dist,
      );
      look.set(
        player.x + fx * (back ? -5 : hood ? 27 : 9),
        p.y + (hood ? 0.5 : 1.0) + (target.y - p.y) * (hood ? 0.9 : 0.45),
        player.z + fz * (back ? -5 : hood ? 27 : 9),
      );
      const snap =
        !this.cameraReady ||
        this.lastMode !== this.cameraMode ||
        this.back !== back;
      const follow = snap || hood ? 1 : 1 - Math.exp(-Math.min(dt, 0.12) * 10);
      this.camera.position.lerp(tmp, follow);
      if (snap) this.focus = look.clone();
      else this.focus.lerp(look, follow);
      this.camera.lookAt(this.focus);
      this.camera.rotateZ(hood ? p.bank * 0.75 : 0);
      // In tight traffic a following car can occupy the chase-camera boom. Cull only
      // the car occluding the view of the player; its physics and scoring keep running.
      const boomX = this.camera.position.x - player.x,
        boomZ = this.camera.position.z - player.z;
      const boomLength = Math.hypot(boomX, boomZ) || 1,
        bx = boomX / boomLength,
        bz = boomZ / boomLength;
      for (const c of r.cars) {
        const dx = c.x - player.x,
          dz = c.z - player.z,
          along = dx * bx + dz * bz;
        const sightHeight =
          p.y +
          1 +
          (this.camera.position.y - p.y - 1) * clamp(along / boomLength, 0, 1);
        const blocks =
          !hood &&
          along > 1.25 &&
          along < boomLength + 2.4 &&
          Math.abs(dx * bz - dz * bx) < 1.65 &&
          sightHeight < c.surface.y + (c.spec.key === "hauler" ? 3.35 : 3.0);
        const model = this.models[c.i];
        model.visible = c === player || !blocks;
        this.shadows.setMatrixAt(
          c.i,
          model.visible ? model.matrix : hiddenShadow,
        );
      }
      this.shadows.instanceMatrix.needsUpdate = true;
      this.smoke.update(r, this.models, this.renderer.domElement.height);
      this.cameraReady = true;
      this.lastMode = this.cameraMode;
      this.back = back;
      this.camera.fov = hood ? 69 : 57 + clamp(player.speed * 0.13, 0, 8);
    }
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.activeScene, this.camera);
  }
}
