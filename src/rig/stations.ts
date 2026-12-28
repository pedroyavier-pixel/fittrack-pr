import { Matrix4, Quaternion } from "three";
import type { Gear } from "./gear";
import {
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
  type Pose,
  type Side,
} from "./pose";
const hand = (s: Side) => (s > 0 ? "Hand_L" : "Hand_R");

// Place the outlet rather than the base. The two local sides are reversed
// when the machine is facing the athlete. Its final cable is telescopic.
function connect(
  g: Gear,
  outlet: Point,
  azimuth: number,
  end: Point,
  restLength: number,
  side?: Side,
  reeving = 1,
) {
  const machine = g.kit.get(side ? "dual-cable" : "tower");
  const tag = side === -1 ? "_R" : "_L";
  const start = turn(v(0.868 * (side || 1), 0, 0.359), azimuth, Y);
  machine.root.rotation.y = rad(azimuth);
  machine.root.position.copy(diff(outlet, start)).setY(0);
  const height = outlet.y + 0.066;
  const distance = outlet.distanceTo(end);
  const travel = (distance - restLength) / (0.64 * reeving);
  if (travel < 0 || travel > 1)
    throw Error("Cable fuera de recorrido " + travel.toFixed(4));
  machine
    .travel("Height" + tag, (1.522 - height) / 0.951)
    .travel("Pull" + tag, travel);
  // Correct the sub-frame error from sampling the kit's sinusoidal travel.
  const rise = 0.64 * travel;
  machine.node("Load" + tag).position.y = 0.565 + rise;
  if (reeving === 2)
    machine.node("Outlet" + tag).rotation.x = (-2 * rise) / 0.066;
  machine.node("WireRear" + tag).scale.y = 1 - rise / (2.105 - 0.772);
  // Upper and lower pin holes beyond the sample clip's default range.
  const mount = machine.node("Carriage" + tag);
  mount.position.y = height;
  machine.node("Vertical" + tag).scale.y = (2.105 - height) / 0.583;
  machine.node("DefaultD" + tag).visible = false;
  const lead = machine.node("Lead" + tag);
  const hook = machine.node("Hook" + tag);
  hook.position.copy(mount.worldToLocal(end.clone()));
  const vector = diff(hook.position, lead.position);
  const length = vector.length();
  if (length < 0.081) throw Error("Gancho dentro de la polea");
  lead.scale.set(1.25, 1.25, (length - 0.081) / 0.108);
  lead.quaternion.setFromUnitVectors(Z, vector.normalize());
  hook.quaternion
    .copy(lead.quaternion)
    .multiply(new Quaternion().setFromAxisAngle(X, -Math.PI / 2));
}

export function stirrup(
  g: Gear,
  p: Point,
  axis: Point,
  outlet: Point,
  side?: Side,
) {
  const handle = g.kit.get("stirrup", "grip" + (side || 0));
  const x = axis.clone().normalize();
  const z = v().crossVectors(x, diff(outlet, p)).normalize();
  const y = v().crossVectors(z, x);
  handle.root.quaternion.setFromRotationMatrix(
    new Matrix4().makeBasis(x, y, z),
  );
  handle.root.position.set(0, 0, 0);
  handle.root.position.copy(diff(p, handle.point("Hand")));
  const lateral = !side && Math.abs(axis.y) < 0.8;
  connect(
    g,
    outlet,
    side ? 180 : 90,
    handle.point("Attach"),
    side ? 0.814 : lateral ? 1.015 : 0.75,
    side,
    side || lateral ? 2 : 1,
  );
}

export function ropeStation(
  g: Gear,
  b: Pose,
  midpoint: Point,
  outlet: Point,
  spread: number,
  pole: Point,
  restLength: number,
) {
  const rope = g.kit.get("rope-double");
  rope.travel("Spread", spread);
  const toward = diff(outlet, midpoint).normalize();
  rope.root.rotation.x = Math.atan2(toward.z, toward.y);
  rope.root.position.set(0, 0, 0);
  const offset = rope.point("Hand_L").setX(0);
  rope.root.position.copy(diff(midpoint, offset));
  for (const s of sides) {
    const p = rope.point(hand(s));
    const axis = diff(p, rope.point("Tail_" + s))
      .normalize()
      .multiplyScalar(s);
    b.arm(s, p, v(pole.x * s, pole.y, pole.z), axis);
  }
  connect(g, outlet, outlet.z < 0 ? 0 : 180, rope.point("Attach"), restLength);
}

export function lowRow(g: Gear, b: Pose, p: Point) {
  const handle = g.kit.get("row-v");
  const outlet = v(0, 0.565, 1.368);
  const toward = diff(outlet, p).normalize();
  handle.root.rotation.x = Math.atan2(toward.z, toward.y);
  handle.root.position.set(0, 0, 0);
  handle.root.position.copy(diff(p, handle.point("Hand_L").setX(0)));
  for (const s of sides)
    b.arm(
      s,
      handle.point(hand(s)),
      v(0.271 * s, -0.26, -1),
      Z.clone().applyQuaternion(handle.root.quaternion).multiplyScalar(s),
    );
  connect(g, outlet, 180, handle.point("Attach"), 0.49);
}

export function latPull(g: Gear, b: Pose, f: number, neutral: boolean) {
  const tower = g.kit.get("lat-pulldown");
  tower.root.position.z = 0.58;
  tower.root.rotation.y = Math.PI;
  tower.travel("SeatHeight", 0.04).travel("PadHeight", 1).travel("Pull", f);
  // Retarget both ends of the run for the longer neutral attachment.
  // Spool the extra cable on the 66 mm sheaves at the same rate.
  const top = neutral ? 2.038 : 1.974;
  const stroke = top - (neutral ? 1.286 : 1.251);
  const hook = tower.node("Hook");
  const rise = stroke * f;
  hook.position.y = top - rise;
  tower.node("Load").position.y = 0.565 + rise;
  tower.node("WireRear").scale.y = 1 - rise / (2.24 - 0.772);
  for (const wheel of ["RearWheel", "FrontWheel"])
    tower.node(wheel).rotateX(((stroke - 0.691) * f) / 0.066);
  tower
    .node("WireFront")
    .scale.set(1.25, (2.24 - hook.position.y - 0.081) / 0.103, 1.25);
  tower.node("DefaultBar").visible = !neutral;
  const bar = neutral
    ? g.kit.get("neutral-close", "grip", tower.node("Attach"))
    : tower;
  // Fit the thigh restraint to the seated hips without changing the tower.
  tower.node("Rollers").position.y = 0.784;
  g.rod(v(0, 0.532, 0.303), v(0, 0.651, 0.303), 0.022);
  const hip = tower.point("Hip");
  b.trunk(hip.y + 0.186, hip.z + 0.03, -6 - 4 * f, 0, 5 + 3 * f);
  for (const s of sides) {
    b.leg(s, v(0.168 * s, 0.084, 0.48));
    b.lift(s, 17 - 20 * f, 5 - 11 * f);
    const target = bar.point(s > 0 ? "Hand_R" : "Hand_L");
    const axis = neutral ? v(0, 0, s) : v(0.21, -s * 0.095, 0).normalize();
    b.arm(
      s,
      target,
      neutral ? v(0.39 * s, -1, -0.36) : v(s, -0.86, -0.25),
      axis,
    );
  }
}

export function smithSquat(
  g: Gear,
  b: Pose,
  pitch: number,
  f: number,
  unlock: number,
) {
  const rack = g.kit.get("smith");
  rack.root.position.z = -0.119;
  const rest = plus(b.point("neck"), turn(v(0, -0.041, -0.148), pitch));
  b.bones.pelvis.position.z += rack.root.position.z - rest.z;
  rack
    .travel("SetSafeties", 0)
    .travel("Unlock", unlock)
    .travel("Spin", f * 0.27)
    .travel("Press", f);
  // Re-index the carriage to the athlete's upper traps along the fixed guides.
  rack.node("Carriage").position.y = rest.y;
  for (const s of sides) b.arm(s, rack.point(hand(s)), v(s, -1, -0.48), X);
}

export function ezCurl(g: Gear, b: Pose, p: Point) {
  const bar = g.kit.get("ez");
  bar.node("G_Root").visible = false;
  bar.root.rotation.x = Math.PI / 2;
  bar.root.position.set(0, 0, 0);
  bar.root.position.copy(diff(p, bar.point("Hand_L").setX(0)));
  for (const s of sides) {
    b.arm(
      s,
      bar.point(hand(s)),
      v(s * 0.14, 0, -1),
      v(-0.13, 0, -s * 0.047).normalize(),
    );
    const sleeve = bar.root.localToWorld(v(0.399 * s, -0.09, 0));
    g.horn(sleeve, s, 0.096);
  }
}

// A counterweight for the assisted platform and the reverse fly lever.
// The cable ends on the moving linkage, independent of the user's grip.
export function counterweight(g: Gear, end: Point, assisted: boolean) {
  if (assisted) connect(g, v(0, 1.85, 0.72), 180, end, 0.8);
  else connect(g, v(0, 1.81, 1.19), 180, end, 0.35);
}
