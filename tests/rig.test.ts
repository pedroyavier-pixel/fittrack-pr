import { readFileSync, statSync } from "node:fs";
import { it, expect } from "vitest";
import { Bone, AnimationMixer, Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { exercises } from "../src/data/training";
import { cardioActivities } from "../src/data/conditioning";
import { anatomy, hiddenRegions, type MotionId } from "../src/rig/catalog";
import data from "../src/rig/anatomy.json";
import muscles from "../src/rig/muscles.json";
import regions from "../src/rig/regions.json";
import { assemble, palette } from "../src/rig/body";
import { loadEquipment } from "../src/rig/equipment";
import { assetsFor } from "../src/rig/equipmentList";
const modelsFor = (id: MotionId) =>
  loadEquipment(
    id,
    async (part) =>
      new Uint8Array(readFileSync("public/equipment/glb/" + part + ".glb"))
        .buffer,
  );
import { handShapes } from "../src/rig/hands";
import { sides, v } from "../src/rig/pose";
import { bake } from "../src/rig/bake";

const ids = Object.keys(data) as MotionId[];
const bytes = readFileSync("public/rig/FitTrack.glb");
const glb = () =>
  new GLTFLoader().parseAsync(
    bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer,
    "",
  );
it("cubre todos los ejercicios y actividades con ficha y alternativa sin WebGL", () => {
  expect(
    [...exercises, ...cardioActivities, { id: "mobility" }]
      .map((e) => e.id)
      .sort(),
  ).toEqual([...ids].sort());
  for (const id of ids) {
    const a = anatomy(id)!;
    expect(a.primary.length).toBeGreaterThan(0);
    const all = [...a.primary, ...a.secondary];
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((k) => Object.hasOwn(muscles, k))).toBe(true);
    expect(statSync("public/rig/poses/" + id + ".webp").size).toBeGreaterThan(
      900,
    );
    expect(a.equipment.length).toBeGreaterThan(4);
    if (a.cardio) expect(a.source).toMatch(/^https:/);
  }
  expect(anatomy("constructor")).toBeUndefined();
});
it("conserva el original, las zonas anatómicas, ambos lados y la máquina en el jalón", async () => {
  const { scene, animations } = await glb();
  const materials = new Set<string>();
  scene.traverse((o) => {
    if ("material" in o) materials.add((o.material as { name: string }).name);
  });
  for (const { L, R } of Object.values(regions)) {
    expect(materials.has(L) && materials.has(R)).toBe(true);
  }
  const { mesh, paint } = assemble(scene);
  expect(mesh.skeleton.bones).toHaveLength(38);
  const a = anatomy("lat-pulldown")!;
  expect(a.primary).toEqual(["lat"]);
  expect(a.secondary.filter((k) => k !== "rh")).toEqual([
    "tm",
    "dp",
    "mt",
    "lt",
    "bi",
    "br",
    "bra",
  ]);
  expect(hiddenRegions(a)).toEqual(["rh"]);
  expect(palette).toEqual({ primary: "#FF7A1A", secondary: "#319EFF" });
  paint({ primary: [], secondary: [] });
  const array = mesh.geometry.attributes.color.array;
  const base = array.slice();
  paint(a);
  expect(array.some((v, i) => v !== base[i])).toBe(true);
  paint({ primary: [], secondary: [] });
  expect(array.every((v, i) => v === base[i])).toBe(true);
  const clip = animations[0];
  expect(clip.name).toBe("LatPulldown");
  expect(clip.duration).toBeCloseTo(4);
  expect(clip.tracks).toHaveLength(117);
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  for (let i = 0; i < 64; i++) {
    mixer.setTime(i / 16);
    const bar = scene.getObjectByName("Bar")!.position;
    const cable = scene.getObjectByName("Cable")!;
    expect(Math.abs(cable.position.y - cable.scale.y / 2 - bar.y)).toBeLessThan(
      0.002,
    );
    for (const s of ["L", "R"]) {
      const wrist = scene
        .getObjectByName("hand" + s)!
        .getWorldPosition(new Vector3());
      expect(Math.hypot(bar.z - wrist.z, bar.y - wrist.y)).toBeLessThan(0.114);
    }
  }
});
it("genera clips independientes con poses continuas y objetivos alcanzables", async () => {
  const { scene } = await glb();
  const bones: Bone[] = [];
  scene.traverse((b) => {
    if (b instanceof Bone) bones.push(b);
  });
  const distinct = new Set<string>();
  for (const id of ids) {
    const { clip, gear, misses } = bake(id, bones, await modelsFor(id));
    expect(
      [...new Set([...gear.kit.items.values()].map((m) => m.id))].sort(),
      id,
    ).toEqual([...assetsFor(id)].sort());
    scene.add(gear.group);
    if (gear.parts.length) {
      expect(
        scene.getObjectByName(gear.parts[0].name) === gear.parts[0],
        id,
      ).toBe(true);
    }
    expect(clip.validate(), id).toBe(true);
    expect(Math.max(...Object.values(misses)), id).toBeLessThan(0.006);
    const joints = clip.tracks.filter((t) => !t.name.startsWith("Gear"));
    expect(joints).toHaveLength(39);
    distinct.add(
      joints.map((t) => t.values[Math.floor(t.values.length * 0.41)]).join(","),
    );
    for (const track of joints) {
      const values = track.values,
        n = track.getValueSize();
      expect(values.every(Number.isFinite), id).toBe(true);
      if (n === 4) {
        const dot = (i: number, j: number) =>
          Math.abs(
            values[i] * values[j] +
              values[i + 1] * values[j + 1] +
              values[i + 2] * values[j + 2] +
              values[i + 3] * values[j + 3],
          );
        let min = 1;
        for (let j = n; j < values.length; j += n)
          min = Math.min(min, dot(j - n, j));
        expect(min, id + " " + track.name).toBeGreaterThan(0.94);
        expect(
          dot(0, values.length - 4),
          id + " " + track.name,
        ).toBeGreaterThan(0.999);
      } else
        expect(
          values.slice(-n).every((n, k) => Math.abs(n - values[k]) < 1e-6),
          id,
        ).toBe(true);
    }
    gear.dispose();
  }
  expect(distinct.size).toBe(ids.length);
});

it("mantiene los dedos dentro de su mano y restaura la malla después del agarre", async () => {
  const { scene } = await glb();
  const { mesh } = assemble(scene);
  const setGrip = handShapes(mesh);
  const { position, normal } = mesh.geometry.attributes;
  const rest = position.array.slice(),
    normals = normal.array.slice();
  for (const side of sides) {
    setGrip(new Set([side]));
    let changed = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) === rest[3 * i]) continue;
      if (rest[3 * i] * side < 0.615)
        throw new Error("La corrección afecta a otra región");
      changed++;
    }
    expect(changed).toBeGreaterThan(50);
    expect(
      position.array.every(Number.isFinite) &&
        normal.array.every(Number.isFinite),
    ).toBe(true);
  }
  setGrip(new Set());
  expect(position.array.every((n, i) => n === rest[i])).toBe(true);
  expect(normal.array.every((n, i) => n === normals[i])).toBe(true);
});

it("alinea el centro y el eje de las manos con las barras, las asas y los discos durante el ciclo", async () => {
  const { scene, animations } = await glb();
  const { mesh } = assemble(scene);
  const mixer = new AnimationMixer(scene);
  // Independently reconstruct the reference cylinder inside each palm,
  // then measure the interpolated pose, including between baked keys.
  const grips = sides.map((side) => {
    const hand = scene.getObjectByName(side === 1 ? "handL" : "handR")!;
    const bind = hand.getWorldQuaternion(new Quaternion()).invert();
    const along = v(0.2 * side, -0.19, 0.04).normalize(),
      across = v(0.19 * side, 0.2, 0).normalize();
    const inward = v().crossVectors(along, across).multiplyScalar(side);
    const offset = along
      .multiplyScalar(0.078)
      .addScaledVector(inward, 0.031)
      .applyQuaternion(bind);
    return { side, hand, offset, axis: across.applyQuaternion(bind) };
  });
  let tested = 0;
  for (const id of ids) {
    const built = bake(id, mesh.skeleton.bones, await modelsFor(id));
    const { clip, gear } = built;
    scene.add(gear.group);
    const active = grips.filter(({ side }) => built.closed.has(side));
    if (active.length) {
      tested++;
      mixer.clipAction(clip).play();
      let maxDistance = 0,
        maxAngle = 0;
      const shafts = gear.parts
        .filter(
          (p) => p.geometry.type === "CylinderGeometry" && p.scale.x < 0.036,
        )
        .map((p) => () => ({
          mid: p.position,
          axis: v(0, 1).applyQuaternion(p.quaternion),
          half: p.scale.y / 2,
        }));
      const goblet = id === "goblet-squat" || id === "goblet-split-squat";
      // Measure the glTF handle sockets in world space, including rotations
      // from every parent. Straight shafts also allow a variable grip width.
      for (const model of gear.kit.items.values()) {
        const socket = (name: string, axis: Vector3, half = 0) => {
          const node = model.node(name);
          shafts.push(() => ({
            mid: model.point(name),
            axis: axis
              .clone()
              .normalize()
              .applyQuaternion(node.getWorldQuaternion(new Quaternion())),
            half,
          }));
        };
        if (model.id.startsWith("dumbbell-")) socket("Hand", v(1), 0.057);
        if (model.id === "straight") {
          socket("Hand_L", v(1), 0.104);
          socket("Hand_R", v(1), 0.104);
        }
        if (model.id === "barbell") socket("Root", v(1), 0.625);
        if (model.id === "stirrup") socket("Hand", v(1), 0.076);
        if (model.id === "lat-wide")
          shafts.push(() => ({
            mid: model.root.localToWorld(v(0, -0.066)),
            axis: v(1),
            half: 0.34,
          }));
        for (const s of sides) {
          const h = s > 0 ? "Hand_L" : "Hand_R";
          if (model.id === "smith") socket(h, v(1));
          if (model.id === "lat-pulldown" && !gear.kit.items.has("grip"))
            socket(h, v(0.21, -s * 0.095));
          if (model.id === "neutral-close" || model.id === "row-v")
            socket(h, v(0, 0, 1));
          if (model.id === "ez") socket(h, v(0.13, s * 0.047));
          if (model.id === "rope-double")
            shafts.push(() => ({
              mid: model.point(h),
              axis: model
                .point(h)
                .sub(model.point("Tail_" + s))
                .normalize(),
              half: 0,
            }));
        }
      }
      for (let j = 0; j < 97; j++) {
        mixer.setTime((j * clip.duration) / 97);
        for (const { hand, offset, axis, side } of active) {
          const q = hand.getWorldQuaternion(new Quaternion());
          const at = offset
            .clone()
            .applyQuaternion(q)
            .add(hand.getWorldPosition(v()));
          const direction = axis.clone().applyQuaternion(q);
          if (goblet || id === "weighted-crunch") {
            const disc = gear.kit.items.get("weight0")!.root;
            const normal = v(1).applyQuaternion(disc.quaternion);
            const delta = at.sub(disc.position);
            const depth = delta.dot(normal);
            expect(Math.abs(depth - (goblet ? 0.116 : 0)), id).toBeLessThan(
              0.002,
            );
            expect(
              Math.abs(
                delta.addScaledVector(normal, -depth).length() -
                  (goblet ? 0.0805 : 0.178),
              ),
              id,
            ).toBeLessThan(0.01);
            maxAngle = Math.max(
              maxAngle,
              Math.asin(Math.abs(direction.dot(normal))),
            );
          } else {
            let best = Infinity,
              distance = Infinity,
              angle = Infinity;
            for (const shaft of shafts) {
              const { mid, axis, half } = shaft();
              const delta = at.clone().sub(mid);
              const d = delta
                .addScaledVector(
                  axis,
                  -Math.max(-half, Math.min(half, delta.dot(axis))),
                )
                .length();
              const a = Math.acos(Math.min(1, Math.abs(axis.dot(direction))));
              if (d + 0.05 * a < best) {
                best = d + 0.05 * a;
                distance = d;
                angle = a;
              }
            }
            maxDistance = Math.max(maxDistance, distance);
            maxAngle = Math.max(maxAngle, angle);
          }
        }
      }
      expect(maxDistance, id).toBeLessThan(0.002);
      expect(maxAngle, id).toBeLessThan(0.02);
      mixer.stopAllAction();
      mixer.uncacheClip(clip);
    }
    gear.dispose();
  }
  expect(tested).toBeGreaterThan(50);
});

it("apoya las palmas abiertas en la colchoneta, la pared y el banco", async () => {
  const { scene } = await glb();
  const { mesh } = assemble(scene);
  const position = mesh.geometry.attributes.position;
  const mixer = new AnimationMixer(scene);
  const samples = sides.map((s) => {
    const origin = scene
      .getObjectByName(s === 1 ? "handL" : "handR")!
      .getWorldPosition(v());
    const d = v(0.2 * s, -0.19, 0.04).normalize();
    const ids: number[] = [];
    for (let i = 0; i < position.count; i++)
      if (
        position.getX(i) * s > 0.575 &&
        v().fromBufferAttribute(position, i).sub(origin).dot(d) > 0
      )
        ids.push(i);
    return { s, ids };
  });
  // Distances from the deformed skin to the top of the mat, the bench
  // cushion or the near face of the wall, measured in metres.
  for (const id of [
    "push-ups",
    "wall-push-up",
    "glute-bridge",
    "single-leg-glute-bridge",
    "exercise-ball-leg-curl",
    "mobility",
    "dumbbell-row",
  ] as const) {
    const { clip, gear } = bake(id, mesh.skeleton.bones, await modelsFor(id));
    scene.add(gear.group);
    mixer.clipAction(clip).play();
    const p = v();
    for (let i = 0; i < 13; i++) {
      mixer.setTime((i * clip.duration) / 13);
      scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      for (const { s, ids } of samples) {
        if (id === "dumbbell-row" && s === 1) continue;
        let distance = Infinity;
        for (const j of ids) {
          mesh.applyBoneTransform(j, p.fromBufferAttribute(position, j));
          const gap =
            id === "wall-push-up"
              ? 0.743 - p.z
              : p.y - (id === "dumbbell-row" ? 0.4985 : 0.001);
          distance = Math.min(distance, gap);
        }
        expect(Math.abs(distance), id).toBeLessThan(0.002);
      }
    }
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    gear.dispose();
  }
});
