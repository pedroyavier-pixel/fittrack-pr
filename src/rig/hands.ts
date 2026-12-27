import { BufferAttribute, Matrix4, Vector3, type SkinnedMesh } from "three";
import { Pose, sides, v, type Side } from "./pose";

// A grasp-specific corrective shape. The artist's skeleton has two links
// per finger. The distal pad needs a third arc to make contact with a shaft.
// Fit in a closed reference pose, then invert the *weighted* skin matrix.
// Consequently the same 38 bones drive the result in Three and in a GLB.
export function handShapes(mesh: SkinnedMesh) {
  const geo = mesh.geometry;
  const { position, normal, skinIndex, skinWeight } = geo.attributes;
  const saved = position.clone(),
    savedNormals = normal.clone();
  const rig = new Pose(mesh.skeleton.bones);
  const candidates: number[] = [];
  for (let i = 0; i < position.count; i++)
    if (Math.abs(position.getX(i)) > 0.615) candidates.push(i);
  const poses = new Map<
    Side,
    { i: number; point: Vector3; amount: number }[]
  >();
  const m = new Matrix4();
  function fit(side: Side) {
    const cache = poses.get(side);
    if (cache) return cache;
    const rows = [];
    const d = v(0.2 * side, -0.19, 0.04).normalize(),
      u = v(0.19 * side, 0.2, 0).normalize();
    const n = v().crossVectors(d, u).multiplyScalar(side);
    const wrist = rig.point("hand", side);
    rig.grasp(side, 1);
    mesh.skeleton.bones[0].updateWorldMatrix(true, true);
    mesh.skeleton.update();
    const mats = mesh.skeleton.boneMatrices;
    for (const i of candidates) {
      if (side * saved.getX(i) < 0) continue;
      const rest = v().fromBufferAttribute(saved, i).sub(wrist);
      const length = rest.dot(d),
        radial = rest.dot(u),
        depth = rest.dot(n);
      if (length < 0.059) continue;
      const thumb = radial > 0.036 && depth > 0.015 && length < 0.11;
      const amount = thumb ? 1 : smooth((length - 0.077) / 0.022);
      if (!amount) continue;
      m.elements.fill(0);
      for (let j = 0; j < 4; j++) {
        const offset = skinIndex.getComponent(i, j) * 16;
        const w = skinWeight.getComponent(i, j);
        for (let k = 0; k < 16; k++) m.elements[k] += w * mats[offset + k];
      }
      const current = v()
        .fromBufferAttribute(saved, i)
        .applyMatrix4(m)
        .sub(wrist);
      const target = current.clone();
      if (!thumb) {
        const finger = Math.max(
          0,
          Math.min(3, Math.floor((0.041 - radial) / 0.0205)),
        );
        const arc = [38.8, 37.0, 38.6, 43.4][finger];
        const theta = -1.2 + arc * (length - 0.088);
        const center = 0.014 * smooth((length - 0.1) / 0.093);
        const thick = depth - center;
        const ridge = 0.0031 * Math.exp(-(((length - 0.127) / 0.008) ** 2));
        const radius = Math.max(
          0.0151,
          0.0258 -
            0.91 * thick +
            ridge +
            0.007 * (1 - smooth((length - 0.088) / 0.021)),
        );
        target
          .copy(d)
          .multiplyScalar(0.078 + Math.cos(theta) * radius)
          .addScaledVector(n, 0.031 + Math.sin(theta) * radius)
          .addScaledVector(
            u,
            radial -
              0.0014 * Math.sign(radial) * smooth((length - 0.131) / 0.053),
          );
      } else {
        const x = current.dot(d) - 0.078,
          z = current.dot(n) - 0.031;
        const dist = Math.hypot(x, z);
        // Keep the opposed thumb pad outside the shaft.
        if (dist < 0.016 && dist > 0.0001)
          target
            .addScaledVector(d, x * (0.016 / dist - 1))
            .addScaledVector(n, z * (0.016 / dist - 1));
      }
      const point = current
        .lerp(target, amount)
        .add(wrist)
        .applyMatrix4(m.invert());
      rows.push({ i, point, amount });
    }
    rig.reset();
    poses.set(side, rows);
    return rows;
  }
  // Selection time only. Open hands always use the artist's neutral mesh.
  return (closed: ReadonlySet<Side>) => {
    position.array.set(saved.array);
    normal.array.set(savedNormals.array);
    const edits = sides.flatMap((side) => (closed.has(side) ? fit(side) : []));
    if (edits.length) {
      for (const { i, point } of edits)
        position.setXYZ(i, point.x, point.y, point.z);
      // Recompute on the unsplit hand and preserve welded body normals.
      const handNormal = new BufferAttribute(
        new Float32Array(normal.count * 3),
        3,
      );
      geo.setAttribute("normal", handNormal);
      geo.computeVertexNormals();
      geo.setAttribute("normal", normal);
      for (const { i, amount } of edits) {
        const n = v()
          .fromBufferAttribute(savedNormals, i)
          .lerp(v().fromBufferAttribute(handNormal, i), amount)
          .normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}
function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}
