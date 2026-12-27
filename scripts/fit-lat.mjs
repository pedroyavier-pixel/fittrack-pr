// Fit the original reach to the reweighted hands, without resampling the
// artist's cycle or touching the tracks for the machine, spine or legs.
// Node 22.6+ with --experimental-strip-types.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { AnimationMixer, Quaternion } from "three";
import {
  Pose,
  solve,
  sides,
  v,
  X,
  diff,
  plus,
  gripReach,
} from "../src/rig/pose.ts";

const file = "public/rig/FitTrack.glb";
const bytes = await readFile(file);
const start = 20 + bytes.readUInt32LE(12);
const data = JSON.parse(bytes.toString("utf8", 20, start));
const source = data.animations[0];
const { scene, animations } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
const bones = [];
scene.traverse((o) => {
  if (o.isBone) bones.push(o);
});
const pose = new Pose(bones),
  mixer = new AnimationMixer(scene);
const clip = animations[0],
  frames = clip.tracks.find((t) => t.name === "handL.quaternion").times;
const offsets = new Map();
for (const ch of source.channels) {
  const name = data.nodes[ch.target.node].name.replace(".", "");
  if (
    ch.target.path !== "rotation" ||
    !/^(clavicle|hand|forearm|upper_arm|thumb|digit|tip)/.test(name)
  )
    continue;
  const acc = data.accessors[source.samplers[ch.sampler].output];
  assert.equal(acc.componentType, 5126);
  assert.equal(acc.type, "VEC4");
  const view = data.bufferViews[acc.bufferView];
  assert.ok(!view.byteStride);
  const offset = start + 8 + (view.byteOffset || 0) + (acc.byteOffset || 0);
  offsets.set(name, { offset, count: acc.count });
}
assert.equal(offsets.size, 26);
mixer.clipAction(clip).play();
const current = (b) => b.getWorldQuaternion(new Quaternion());
function aim(b, prev, next, q) {
  const swing = new Quaternion().setFromUnitVectors(
    prev.normalize(),
    next.normalize(),
  );
  b.quaternion
    .copy(current(b.parent).invert())
    .multiply(swing)
    .multiply(q)
    .normalize();
}
const last = new Map();
for (const [i, t] of frames.entries()) {
  mixer.setTime(t);
  const bar = scene.getObjectByName("Bar").position;
  for (const side of sides) {
    const k = side === 1 ? "L" : "R";
    const old = pose.point("upper_arm", side),
      b = pose.point("forearm", side),
      c = pose.point("hand", side);
    const upper = pose.bones["upper_arm" + k],
      lower = pose.bones["forearm" + k];
    const arm = current(upper),
      fore = current(lower);
    const scapula = pose.bones["clavicle" + k];
    const lift = Math.max(0, (bar.y - 1.915) / 0.221);
    scapula.quaternion.premultiply(
      new Quaternion().setFromAxisAngle(v(0, 0, 1), side * 0.048 * lift * lift),
    );
    const a = pose.point("upper_arm", side);
    const center = plus(bar, X, c.x);
    const radial = diff(center, c).normalize();
    const { joint, end, miss } = solve(
      a,
      plus(center, radial, -gripReach),
      diff(b, old),
      old.distanceTo(b),
      b.distanceTo(c),
    );
    assert.ok(miss < 0.0001, "Unreachable pulldown grip");
    aim(upper, diff(b, old), diff(joint, a), arm);
    aim(lower, diff(c, b), diff(end, joint), fore);
    pose.closeOn(side, radial, X, 0.969);
  }
  for (const [name, { offset, count }] of offsets) {
    if (count === 2 && i !== 0 && i !== frames.length - 1) continue;
    assert.ok(count === 2 || count === frames.length);
    const q = pose.bones[name].quaternion.clone().normalize();
    if (last.has(name) && q.dot(last.get(name)) < 0)
      q.set(-q.x, -q.y, -q.z, -q.w);
    last.set(name, q);
    const sample = count === 2 ? (i ? 1 : 0) : i;
    q.toArray().forEach((value, j) =>
      bytes.writeFloatLE(value, offset + 16 * sample + j * 4),
    );
  }
}
await writeFile(file, bytes);
console.log("Jalón ajustado en " + frames.length + " instantes originales");
