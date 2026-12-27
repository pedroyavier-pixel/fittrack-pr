// glTF space, metres. +Y is up, +Z is anterior and +X is anatomical left.
import { Bone, Matrix4, Quaternion, Vector3 } from "three";
export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const X = v(1),
  Y = v(0, 1),
  Z = v(0, 0, 1),
  down = v(0, -1);
export const sides = [1, -1] as const;
export type Side = (typeof sides)[number];
export type Point = Vector3;
export const rad = (degrees: number) => (degrees * Math.PI) / 180;
export const turn = (p: Point, degrees: number, axis = X) =>
  p.clone().applyAxisAngle(axis, rad(degrees));
export const plus = (a: Point, b: Point, f = 1) =>
  a.clone().addScaledVector(b, f);
export const diff = (a: Point, b: Point) => a.clone().sub(b);
export const along = (a: Point, b: Point, f: number) => a.clone().lerp(b, f);
export const clamp = (a: number) => Math.max(0, Math.min(a, 1));
export const ease = (a: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(a));
export const gripReach = Math.hypot(0.078, 0.031);
const gripAngle = (Math.atan2(0.031, 0.078) * 180) / Math.PI;
const rot = (axis: Point, degrees: number) =>
  new Quaternion().setFromAxisAngle(axis, rad(degrees));
const key = (s: Side) => (s === 1 ? "L" : "R");
const world = (b: Bone) => b.getWorldPosition(v());
function frame(aim: Point, face: Point) {
  const y = aim.clone().normalize(),
    x = v().crossVectors(y, face);
  if (x.lengthSq() < 1e-10) x.crossVectors(y, Math.abs(y.x) < 0.85 ? X : Z);
  x.normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, y, v().crossVectors(x, y)),
  );
}

// Solve a two-link limb without scaling either bone. The pole is the direction
// the intermediate joint faces, projected onto the plane normal to the target.
export function solve(a: Point, b: Point, pole: Point, l1: number, l2: number) {
  const axis = diff(b, a),
    length = axis.length();
  const d = Math.max(
    Math.abs(l1 - l2) + 0.001,
    Math.min(length, l1 + l2 - 0.00035),
  );
  axis.normalize();
  const h = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const normal = plus(pole, axis, -axis.dot(pole)).normalize();
  const joint = plus(a, axis, h).addScaledVector(
    normal,
    Math.sqrt(Math.max(0, l1 * l1 - h * h)),
  );
  return { joint, end: plus(a, axis, d), miss: Math.abs(d - length) };
}
export class Pose {
  bones: Record<string, Bone> = {};
  private bind: Record<
    string,
    { q: Quaternion; local: Quaternion; pos: Point }
  > = {};
  private twist: Record<string, number> = {};
  private checks: { joint: string; error: number }[] = [];
  constructor(bones: Bone[]) {
    for (const b of bones) {
      this.bones[b.name] = b;
      this.bind[b.name] = {
        q: b.getWorldQuaternion(new Quaternion()),
        local: b.quaternion.clone(),
        pos: b.position.clone(),
      };
    }
  }
  readonly closed = new Set<Side>();
  private breath = 0;
  reset(t = 0) {
    this.breath = Math.sin(t * 2 * Math.PI);
    this.checks = [];
    for (const [name, b] of Object.entries(this.bones)) {
      b.position.copy(this.bind[name].pos);
      b.quaternion.copy(this.bind[name].local);
    }
  }
  get diagnostics() {
    return this.checks;
  }
  point(name: string, s?: Side) {
    return world(this.bones[name + (s ? key(s) : "")]);
  }
  rotate(name: string, q: Quaternion) {
    const b = this.bones[name];
    b.quaternion
      .copy(b.parent!.getWorldQuaternion(new Quaternion()))
      .invert()
      .multiply(q)
      .multiply(this.bind[name].q);
  }
  trunk(y = 0.94, z = 0, pitch = 0, bend = 0, head = 0, yaw = 0, x = 0) {
    const b = this.bones;
    b.pelvis.position.set(x, y, z);
    b.pelvis.quaternion.copy(rot(X, pitch));
    b.spine.quaternion.copy(rot(X, bend * 0.55));
    b.chest.quaternion
      .copy(rot(X, bend * 0.45 + 0.48 * this.breath))
      .multiply(rot(Y, yaw));
    b.neck.quaternion.copy(rot(X, head * 0.55 - 0.75 * this.breath));
    b.head.quaternion.copy(rot(X, head * 0.45 + 0.23 * this.breath));
  }
  lift(s: Side, degrees: number, reach = 0) {
    const n = "clavicle" + key(s);
    this.bones[n].quaternion
      .copy(rot(Z, s * degrees))
      .multiply(rot(Y, -s * reach))
      .multiply(this.bind[n].local);
  }
  private align(n: string, rest: Point, dir: Point, face: Point) {
    this.rotate(n, frame(dir, face).multiply(frame(rest, Z).invert()));
  }
  leg(s: Side, ankle: Point, pole = Z, pitch = 0, toe = 0) {
    const k = key(s),
      hip = this.point("thigh", s);
    const { joint, end, miss } = solve(hip, ankle, pole, 0.45128, 0.41062);
    this.checks.push({ joint: "ankle" + k, error: miss });
    const a = diff(joint, hip),
      b = diff(end, joint);
    this.align("thigh" + k, v(s * 0.03, -0.45, 0.016), a, b.clone().negate());
    this.align("shin" + k, v(s * 0.016, -0.41, -0.016), b, a);
    this.rotate("foot" + k, rot(Y, s * toe).multiply(rot(X, pitch)));
    return end;
  }
  // The contact target is the centre of the handle, not the wrist joint.
  // Re-solve the elbow after projecting the wrist onto the grip plane.
  arm(
    s: Side,
    grip: Point,
    pole: Point,
    axis: Point = X,
    curl = 1,
    flat?: Point,
  ) {
    const k = key(s),
      shoulder = this.point("upper_arm", s);
    const handle = axis.clone().normalize();
    const grasp = !flat && curl >= 0.7;
    const target = flat ? diff(grip, flat) : grip;
    let solution = solve(
      shoulder,
      target,
      pole,
      0.3397,
      0.27875 + (flat ? 0 : grasp ? gripReach : 0.092),
    );
    if (grasp) {
      // Move the elbow along its solution circle, toward a forearm
      // perpendicular to the handle. Limit the adjustment near extension
      // and keep the sign of the anatomical elbow pole.
      const path = diff(target, shoulder).normalize();
      const plane = plus(handle, path, -path.dot(handle));
      const arm = diff(solution.joint, shoulder);
      const e = plus(arm, path, -path.dot(arm)).normalize();
      const delta = diff(target, solution.joint).normalize().dot(handle);
      const tangent = plus(plane, e, -e.dot(plane));
      pole = plus(e, tangent, delta * 1.87);
      solution = solve(shoulder, target, pole, 0.3397, 0.27875 + gripReach);
    }
    let palmAxis = diff(solution.end, solution.joint).normalize();
    if (grasp) {
      for (let i = 0; i < 3; i++) {
        palmAxis.addScaledVector(handle, -handle.dot(palmAxis)).normalize();
        solution = solve(
          shoulder,
          plus(target, palmAxis, -gripReach),
          pole,
          0.3397,
          0.27875,
        );
        if (i < 2) palmAxis = diff(solution.end, solution.joint).normalize();
      }
    } else if (flat) palmAxis = flat.clone().normalize();
    const { joint, end, miss } = solution;
    this.checks.push({ joint: "hand" + k, error: miss });
    const a = diff(joint, shoulder),
      b = diff(end, joint).normalize();
    const resting = v(s * 0.2, -0.19, 0.04);
    const palm = v().crossVectors(handle, palmAxis).normalize();
    const torso = this.bones.chest.getWorldQuaternion(new Quaternion());
    const elevation = a.dot(Y.clone().applyQuaternion(torso)) / a.length();
    const overhead = ease((elevation - 0.08) / 0.83);
    const forward = Z.clone().applyQuaternion(torso);
    const humeralFace = b.clone().normalize();
    if (overhead > 0) humeralFace.addScaledVector(forward, overhead * 0.84);
    this.align("upper_arm" + k, v(0.23 * s, -0.25, 0), a, humeralFace);
    // The elbow hinge establishes neutral roll. Unwrap before distributing
    // the remaining pronation between the radius and the hand.
    const inner = v().crossVectors(b, a).cross(b).negate().normalize();
    let roll = Math.atan2(
      b.dot(v().crossVectors(inner, palm)),
      inner.dot(palm),
    );
    const last = this.twist[k] ?? roll;
    roll += Math.round((last - roll) / (2 * Math.PI)) * 2 * Math.PI;
    this.twist[k] = roll;
    const foreQ = frame(b, inner.applyAxisAngle(b, roll * 0.49));
    this.rotate("forearm" + k, foreQ.multiply(frame(resting, Z).invert()));
    if (grasp) this.closeOn(s, palmAxis, handle, curl);
    else {
      this.rotate(
        "hand" + k,
        frame(palmAxis, palm).multiply(frame(resting, Z).invert()),
      );
      this.grasp(s, curl, !!flat);
    }
    return flat
      ? plus(end, flat)
      : grasp
        ? plus(end, palmAxis, gripReach)
        : end;
  }
  closeOn(s: Side, radial: Point, axis: Point, curl = 1) {
    // Extension about the shaft brings the shaft under the knuckles and
    // leaves room for the pads on the palmar side of the closed fingers.
    this.closed.add(s);
    const d = turn(radial, -gripAngle, axis);
    const q = frame(d, v().crossVectors(axis, d)).multiply(
      frame(v(s * 0.2, -0.19, 0.04), Z).invert(),
    );
    this.rotate("hand" + key(s), q);
    this.grasp(s, curl);
  }
  grasp(s: Side, curl: number, support = false) {
    const k = key(s),
      hand = this.bones["hand" + k];
    const q = hand
      .getWorldQuaternion(new Quaternion())
      .multiply(this.bind["hand" + k].q.clone().invert());
    const distal = v(0.2 * s, -0.19, 0.04).normalize();
    const across = v(s * 0.19, 0.2, 0).normalize();
    const inside = v().crossVectors(distal, across).multiplyScalar(s);
    const hinge = across.clone().multiplyScalar(-s).applyQuaternion(q);
    for (let j = 0; j < 4; j++) {
      // The little finger and ring finger wrap slightly further. A light
      // splay opens the web space when the palm supports the body.
      const spread = rot(
        inside,
        s * (4.5 - 3 * j) * (support ? 1.9 : 1 - curl),
      );
      const base = rot(hinge, curl * [56, 56, 56, 54][j])
        .multiply(q)
        .multiply(spread);
      this.rotate("digit" + j + k, base);
      this.rotate(
        "tip" + j + k,
        rot(hinge, curl * [73, 73, 69, 66][j]).multiply(base),
      );
    }
    const thumb = (d: number, u: number, z: number) =>
      distal
        .clone()
        .multiplyScalar(d)
        .addScaledVector(across, u)
        .addScaledVector(inside, z)
        .normalize();
    const oppose = new Quaternion().setFromUnitVectors(
      thumb(0.061, 0.024, 0.022),
      support ? thumb(0.042, 0.046, 0.0035) : thumb(0.009, -0.034, 0.058),
    );
    this.rotate(
      "thumb" + k,
      q.clone().multiply(new Quaternion().slerp(oppose, support ? 1 : curl)),
    );
  }
}
