import type { Group } from "three";
import { Gear } from "./gear";
import { v, X, sides } from "./pose";
export function latStation(actor: Group) {
  // Attach collars to the original animated bar in world space. The source
  // cable, bar, seat, leg roller and footrest retain all their original tracks.
  const bar = actor.getObjectByName("Bar")!;
  // Crop the straight end caps inside the bent sleeves.
  bar.scale.y = 0.82;
  const trim = new Gear();
  for (const s of sides) {
    trim.bar(v(0.402 * s), X, 0.183, 0.0185, "rubber");
    trim.bar(v(0.307 * s), X, 0.014, 0.021);
    trim.bar(v(0.49 * s), X, 0.014, 0.021);
    trim.bar(v(0.031 * s), X, 0.019, 0.029, "iron");
    trim.rod(v(0.49 * s), v(0.61 * s, -0.041), 0.016);
  }
  trim.rod(v(0, 0.012), v(0, 0.071), 0.017, "iron");
  trim.orb(v(0, 0.066), 0.022, "rubber");
  const seat = new Gear();
  seat.box(v(0, 0.81, 0.082), v(0.37, 0.07, 0.377));
  seat.box(v(0, 0.408, 0.514), v(0.449, 0.056, 0.266), 0, "iron");
  seat.bar(v(0, 0.438, 0.098), X, 0.537, 0.043, "iron");

  // PropertyBinding resolves by name, also on invisible nodes. The two
  // permanent assemblies must never shadow a different action’s tracks.
  trim.parts.forEach((mesh, i) => (mesh.name = "LatGrip" + i));
  seat.parts.forEach((mesh, i) => (mesh.name = "LatSeat" + i));
  trim.group.name = "Grip";
  seat.group.name = "Bench";
  // Apply the local inverse once. The assembly inherits the original track.
  trim.group.quaternion.copy(bar.quaternion).invert();
  trim.group.scale.set(1 / 0.82, 1, 1);
  bar.add(trim.group);
  actor.add(seat.group);
  return { seat, trim };
}
