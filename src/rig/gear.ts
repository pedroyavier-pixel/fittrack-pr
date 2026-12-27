import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  along,
  diff,
  plus,
  rad,
  sides,
  turn,
  v,
  X,
  Y,
  Z,
  type Point,
} from "./pose";
// A stable node per physical part lets AnimationMixer animate the equipment
// on the same clock as the skeleton. Geometry and finishes are shared.
const finishes = {
  rubber: 0x262b36,
  steel: 0xb8c3d2,
  iron: 0x484f5e,
  pad: 0x30333d,
  cable: 0x919bac,
  trim: 0xe9843a,
  ball: 0x536681,
  glass: 0x70869a,
};
type Finish = keyof typeof finishes;
// A recessed centre, raised outer lip and rounded edge in one draw call.
// Share the profile across the different sizes of plate and both hands.
function plate() {
  const profile = [
    [0, 0.48],
    [0.275, 0.48],
    [0.301, 0.465],
    [0.326, 0.398],
    [0.348, 0.392],
    [0.738, 0.392],
    [0.767, 0.4],
    [0.79, 0.47],
    [0.809, 0.49],
    [0.911, 0.49],
    [0.951, 0.466],
    [0.986, 0.409],
    [1, 0.322],
    [1, 0.077],
    [0.993, 0.047],
    [0.993, 0],
  ];
  const disc = new T.LatheGeometry(
    [
      ...profile.map(([r, h]) => new T.Vector2(r, -h)),
      ...profile
        .slice(0, -1)
        .reverse()
        .map(([r, h]) => new T.Vector2(r, h)),
    ],
    32,
  );
  disc.normalizeNormals();
  return disc;
}
export class Gear {
  group = new T.Group();
  parts: T.Mesh[] = [];
  index = 0;
  private framed = false;
  private shapes = {
    disc: plate(),
    box: new RoundedBoxGeometry(1, 1, 1, 1, 0.08),
    rod: new T.CylinderGeometry(1, 1, 1, 20),
    orb: new T.SphereGeometry(1, 28, 20),
  };
  private materials = new Map<Finish, T.MeshStandardMaterial>();
  constructor() {
    this.group.name = "Apparatus";
  }
  begin() {
    this.framed = this.parts.length > 0;
    this.index = 0;
  }
  private part(type: keyof Gear["shapes"], f: Finish) {
    let m = this.parts[this.index];
    if (!m) {
      if (!this.materials.has(f))
        this.materials.set(
          f,
          new T.MeshStandardMaterial({
            color: finishes[f],
            metalness: f === "steel" ? 0.56 : 0.14,
            roughness: f === "pad" ? 0.86 : 0.46,
            transparent: f === "glass",
            opacity: f === "glass" ? 0.18 : 1,
            depthWrite: f !== "glass",
          }),
        );
      m = new T.Mesh(this.shapes[type], this.materials.get(f));
      m.name = "Gear" + this.index;
      this.parts.push(m);
      this.group.add(m);
    }
    this.index++;
    return m;
  }
  box(at: Point, size: Point, angle = 0, finish: Finish = "pad") {
    const m = this.part("box", finish);
    m.position.copy(at);
    m.scale.copy(size);
    m.rotation.set(rad(angle), 0, 0);
    return m;
  }
  orb(at: Point, r: number, finish: Finish = "rubber") {
    const m = this.part("orb", finish);
    m.position.copy(at);
    m.scale.setScalar(r);
    return m;
  }
  rod(a: Point, b: Point, r = 0.018, f: Finish = "steel") {
    const disc =
      r >= 0.06 && (f === "iron" || f === "rubber") && a.distanceTo(b) < 0.1;
    const m = this.part(disc ? "disc" : "rod", f);
    m.position.copy(along(a, b, 0.5));
    m.scale.set(r, Math.max(0.0001, a.distanceTo(b)), r);
    const direction = diff(b, a).normalize();
    // A cylinder is axially symmetric. Pick the closer end to avoid a
    // discontinuous half-turn when the rod points straight down.
    if (this.framed) {
      const previous = Y.clone().applyQuaternion(m.quaternion);
      if (previous.dot(direction) < 0) direction.negate();
      m.quaternion.premultiply(
        new T.Quaternion().setFromUnitVectors(previous, direction),
      );
    } else m.quaternion.setFromUnitVectors(Y, direction);
    return m;
  }
  bar(p: Point, axis: Point = X, len = 1.28, r = 0.015, f: Finish = "steel") {
    this.rod(plus(p, axis, -len / 2), plus(p, axis, len / 2), r, f);
  }
  weight(p: Point, axis: Point = X, large = false) {
    this.bar(p, axis, large ? 1.68 : 0.322, 0.016);
    for (const s of sides) {
      const d = large ? 0.643 : 0.104;
      this.bar(
        plus(p, axis, (d - 0.029) * s),
        axis,
        0.02,
        large ? 0.036 : 0.025,
        "steel",
      );
      this.bar(
        plus(p, axis, d * s),
        axis,
        0.042,
        large ? 0.175 : 0.084,
        "rubber",
      );
      this.bar(
        plus(p, axis, (d + 0.029) * s),
        axis,
        0.021,
        large ? 0.141 : 0.074,
        "iron",
      );
      this.bar(
        plus(p, axis, (d + 0.047) * s),
        axis,
        0.014,
        large ? 0.047 : 0.029,
        "steel",
      );
    }
  }
  bench(at: Point, length = 0.86, angle = 0, width = 0.32, legs = true) {
    this.box(at, v(width, 0.085, length), angle);
    const axis = turn(Z, angle);
    if (legs)
      for (const s of sides) {
        const top = plus(at, axis, s * length * 0.32);
        this.rod(top, v(top.x, 0.036, top.z), 0.036, "iron");
        this.bar(v(top.x, 0.036, top.z), X, 0.5, 0.035, "rubber");
      }
  }
  seat(y = 0.565, z = 0, back = false) {
    this.bench(v(0, y - 0.154, z + 0.066), 0.39, 0, 0.386);
    if (back) this.bench(v(0, y + 0.241, z - 0.185), 0.754, 84, 0.322, false);
  }
  pulley(at: Point, end: Point, base = 0) {
    const side = at.x === 0 ? 0 : Math.sign(at.x);
    const mount = plus(
      at,
      v(0.075 * side, 0, side ? 0 : 0.09 * Math.sign(at.z)),
    );
    const top = Math.max(at.y + 0.105, 1.93);
    const center = v(mount.x, base, mount.z);
    const rail = side ? Z : X;
    const outside = side ? v(side, 0, 0) : v(0, 0, Math.sign(at.z));
    const post = plus(center, outside, 0.12);
    const size = (height: number, width: number, depth: number) =>
      side ? v(depth, height, width) : v(width, height, depth);
    this.box(plus(center, Y, 0.034), size(0.068, 0.59, 0.39), 0, "rubber");
    this.box(
      plus(center, Y, (top - base) / 2),
      size(top - base, 0.072, 0.076),
      0,
      "iron",
    );
    this.box(
      plus(plus(center, Y, top - base), outside, 0.06),
      size(0.08, 0.26, 0.218),
      0,
      "iron",
    );
    for (const sign of sides) {
      const pin = plus(post, rail, 0.082 * sign);
      this.rod(pin, plus(pin, Y, top - base), 0.009);
    }
    this.box(plus(post, Y, 0.201), size(0.27, 0.263, 0.128), 0, "rubber");
    const lift = Math.min(top - base - 0.55, 0.41 * at.distanceTo(end));
    const stack = plus(post, Y, 0.438 + lift);
    this.box(stack, size(0.195, 0.263, 0.128), 0, "iron");
    this.box(
      plus(stack, outside, -0.066),
      size(0.012, 0.132, 0.011),
      0,
      "trim",
    );
    this.rod(stack, plus(post, Y, top - base), 0.005, "cable");
    this.box(mount, size(0.146, 0.081, 0.096), 0, "pad");
    this.bar(at, side ? Z : X, 0.056, 0.053, "rubber");
    this.bar(at, side ? Z : X, 0.062, 0.022, "steel");
    this.rod(at, end, 0.006, "cable");
  }
  mat(z = 0) {
    this.box(v(0, -0.012, z), v(0.78, 0.026, 2.06), 0, "rubber");
  }
  pad(p: Point, axis = X, length = 0.47) {
    this.bar(p, axis, length, 0.062, "pad");
    this.bar(p, axis, length + 0.04, 0.024);
  }
  dispose() {
    this.group.removeFromParent();
    for (const g of Object.values(this.shapes)) g.dispose();
    for (const m of this.materials.values()) m.dispose();
  }
}
