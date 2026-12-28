import * as T from "three";
import { Equipment, type Models } from "./equipment";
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
export class Gear {
  group = new T.Group();
  parts: T.Mesh[] = [];
  index = 0;
  private framed = false;
  private shapes = {
    box: new RoundedBoxGeometry(1, 1, 1, 1, 0.08),
    rod: new T.CylinderGeometry(1, 1, 1, 20),
    orb: new T.SphereGeometry(1, 28, 20),
  };
  private materials = new Map<Finish, T.MeshStandardMaterial>();
  readonly kit: Equipment;
  private weights = 0;
  constructor(models: Models) {
    this.kit = new Equipment(this.group, models);
    this.group.name = "Apparatus";
  }
  begin() {
    this.framed = this.parts.length > 0;
    this.index = 0;
    this.weights = 0;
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
    const m = this.part("rod", f);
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
    const model = this.kit
      .get(
        large ? "barbell" : this.kit.variant("dumbbell"),
        "weight" + this.weights++,
      )
      .place(p, axis);
    if (large) {
      model.travel("Spin", Math.abs(p.y - 0.65) * 0.31);
      for (const s of sides) {
        const id = this.kit.variant("plate");
        const socket = model.node("Load_" + s);
        const half = id === "plate-45lb" ? 0.0235 : 0.0182;
        this.kit.get(id, "sleeve" + s, socket).place(v(s * (half + 0.002)));
      }
    }
    return model;
  }
  plate(p: Point, axis: Point = X) {
    return this.kit
      .get(this.kit.variant("plate"), "weight" + this.weights++)
      .place(p, axis);
  }
  horn(p: Point, s: number, distance = 0.12) {
    this.bar(plus(p, X, s * distance * 0.6), X, distance * 1.7, 0.024);
    this.bar(plus(p, X, s * (distance - 0.034)), X, 0.017, 0.038, "rubber");
    this.plate(plus(p, X, s * distance));
    this.bar(plus(p, X, s * (distance + 0.034)), X, 0.017, 0.035, "trim");
  }
  adjustable(at: Point, angle = 0, yaw = 0, height = 0.448) {
    const bench = this.kit.get("bench").place(at);
    bench.root.rotation.y = rad(yaw);
    bench.root.scale.y = height / 0.448;
    bench.travel("Incline", angle / 73.34);
    return bench;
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
  mat(z = 0) {
    this.box(v(0, -0.012, z), v(0.78, 0.026, 2.06), 0, "rubber");
  }
  pad(p: Point, axis = X, length = 0.47) {
    this.bar(p, axis, length, 0.062, "pad");
    this.bar(p, axis, length + 0.04, 0.024);
    for (const s of sides) {
      this.bar(
        plus(p, axis, (length * 0.5 - 0.009) * s),
        axis,
        0.004,
        0.0625,
        "iron",
      );
      this.bar(
        plus(p, axis, (length * 0.5 + 0.004) * s),
        axis,
        0.007,
        0.043,
        "rubber",
      );
    }
  }
  dispose() {
    this.group.removeFromParent();
    this.kit.dispose();
    for (const g of Object.values(this.shapes)) g.dispose();
    for (const m of this.materials.values()) m.dispose();
  }
}
