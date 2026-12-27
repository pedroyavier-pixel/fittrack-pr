import {
  AnimationClip,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
  type Bone,
  type Object3D,
} from "three";
import { Pose } from "./pose";
import { action } from "./actions";
import { Gear } from "./gear";
import { type MotionId } from "./catalog";

// Build the selected clip once. No IK, geometry creation or React updates
// in the render loop. Constant tracks are represented by a single key.
export function bake(id: MotionId, bones: Bone[]) {
  const solver = new Pose(bones),
    gear = new Gear();
  const { duration, frame, pose } = action(id, solver, gear);
  const tracks = new Map<string, number[]>(),
    times: number[] = [];
  const misses: Record<string, number> = {};
  // The short leg drive in the rowing stroke accelerates both the seat
  // and the handle. Sample it more finely to preserve contact in between.
  const steps = Math.max(48, Math.ceil(duration * (id === "row" ? 60 : 24)));
  function record(node: Object3D, prop: "position" | "quaternion" | "scale") {
    const name = node.name + "." + prop;
    const buf = tracks.get(name) || [];
    if (!tracks.has(name)) tracks.set(name, buf);
    node[prop].toArray(buf, buf.length);
  }
  for (let i = 0; i <= steps; i++) {
    times.push((duration * i) / steps);
    solver.reset(i / steps);
    gear.begin();
    pose(i / steps);
    for (const { joint, error } of solver.diagnostics)
      misses[joint] = Math.max(misses[joint] || 0, error);
    if (gear.parts.length !== gear.index)
      throw Error("Cambio de equipo durante " + id);
    for (const bone of bones) {
      record(bone, "quaternion");
      if (bone.name === "pelvis") record(bone, "position");
    }
    for (const obj of gear.parts) {
      record(obj, "position");
      record(obj, "quaternion");
      record(obj, "scale");
    }
  }
  solver.reset();
  const keys = Array.from(tracks, ([name, values]) => {
    const quaternion = name.endsWith(".quaternion"),
      stride = quaternion ? 4 : 3;
    const constant = values.every(
      (n, i) => Math.abs(n - values[i % stride]) < 1e-7,
    );
    const Track = quaternion ? QuaternionKeyframeTrack : VectorKeyframeTrack;
    return new Track(
      name,
      constant ? [0] : times,
      constant ? values.slice(0, stride) : values,
    );
  });
  return {
    clip: new AnimationClip(id, duration, keys),
    gear,
    frame,
    misses,
    closed: solver.closed,
  };
}
