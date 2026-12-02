import { Euler, Quaternion, Vector3 } from "three";

const angles = new Euler(0, 0, 0, "YXZ");
const point = new Vector3();
function height(track, car, x, z) {
  const { s, d } = track.project(x, z, car.s);
  return track.sample(s, d).y;
}

// Resolve the road slope in chassis axes, including when the car is sideways on a bank.
export function chassisPose(track, car) {
  const pose = (car.groundPose ??= { rotation: new Quaternion(), y: 0 });
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw);
  const slope = (x, z) =>
    (height(track, car, car.x + x, car.z + z) -
      height(track, car, car.x - x, car.z - z)) /
    (2 * Math.hypot(x, z));
  const pitch = -Math.atan(slope(sin * 1.48, cos * 1.48));
  const roll = Math.atan(slope(cos * 0.94, -sin * 0.94) * Math.cos(pitch));
  pose.rotation.setFromEuler(
    angles.set(pitch - car.pitch, car.yaw, roll + car.roll, "YXZ"),
  );
  pose.y = car.surface.y + 0.035;
  // Bound each wheel contact and the low perimeter of the yielded chassis.
  const support = (x, y, z) => {
    point.set(x, y, z).applyQuaternion(pose.rotation);
    pose.y = Math.max(
      pose.y,
      height(track, car, car.x + point.x, car.z + point.z) - point.y + 0.012,
    );
  };
  for (const x of [-1, 1]) {
    for (const z of [-1.48, 1.43]) {
      const i = (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0),
        t = car.tires[i];
      if (!car.lostParts.has("wheel" + i))
        support(
          x * 0.99 + t.mount[0],
          car.lostParts.has("tire" + i) ? 0.12 : 0.105 * (1 - t.pressure),
          z + t.mount[2],
        );
    }
    for (let row = 0; row < 5; row++) {
      const n = 3 * (row * 6 + (x > 0 ? 2 : 0)),
        offset = car.cage.offset;
      support(
        x * 1.06 + offset[n],
        0.1 + offset[n + 1],
        (row - 2) * 1.22 + offset[n + 2],
      );
    }
  }
  return pose;
}
