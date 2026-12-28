import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { AnimationMixer, Quaternion } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import catalog from "../docs/equipo-3d.json";
import data from "../src/rig/anatomy.json";
import type { MotionId } from "../src/rig/catalog";
import { bake } from "../src/rig/bake";
import { assemble } from "../src/rig/body";
import { loadEquipment } from "../src/rig/equipment";
import { assetsFor, library } from "../src/rig/equipmentList";
import { sides, v } from "../src/rig/pose";

const bytes = (path: string) =>
  new Uint8Array(readFileSync("public/" + path)).buffer;
const models = (id: MotionId) =>
  loadEquipment(id, async (key) => bytes("equipment/glb/" + key + ".glb"));
const ids = Object.keys(data) as MotionId[];

it("abre el catálogo original, conserva anclajes y canales, y separa una sola torre", async () => {
  const loader = new GLTFLoader();
  let count = 0;
  expect(catalog.length).toBe(27);
  for (const entry of catalog) {
    const source = bytes("equipment/" + entry.url);
    expect(source.byteLength, entry.id).toBe(entry.bytes);
    const { scene, animations } = await loader.parseAsync(source, "");
    for (const name of entry.sockets)
      expect(scene.getObjectByName(name), entry.id + " " + name).toBeDefined();
    expect(animations.map((a) => a.name).sort()).toEqual(
      Object.keys(entry.clipNodes).sort(),
    );
    for (const clip of animations) {
      expect(clip.duration).toBeCloseTo(4);
      expect(clip.validate()).toBe(true);
      for (const track of clip.tracks)
        expect(scene.getObjectByName(track.name.split(".")[0])).toBeDefined();
      count++;
    }
  }
  expect(count).toBe(33);
  expect(library.slice().sort()).toEqual(
    [...new Set(ids.flatMap(assetsFor))].sort(),
  );
  expect(bytes("equipment/glb/tower.glb").byteLength).toBeLessThan(
    bytes("equipment/glb/dual-cable.glb").byteLength * 0.55,
  );
  expect(assetsFor("push-ups")).toHaveLength(0);
  expect(assetsFor("lat-pulldown")).toEqual(["lat-pulldown"]);
  expect(assetsFor("standing-cable-reverse-fly")).toEqual([
    "dual-cable",
    "stirrup",
  ]);
});

async function rig() {
  const { scene } = await new GLTFLoader().parseAsync(
    bytes("rig/FitTrack.glb"),
    "",
  );
  const { mesh } = assemble(scene);
  const mixer = new AnimationMixer(scene);
  return { scene, mesh, mixer };
}

it("mantiene tensos los tramos, unidos los ganchos y sincronizadas las placas y las ruedas", async () => {
  const { scene, mesh, mixer } = await rig();
  let circuits = 0;
  for (const id of ids.filter((id) =>
    assetsFor(id).some((a) =>
      ["tower", "dual-cable", "lat-pulldown"].includes(a),
    ),
  )) {
    const { gear, clip } = bake(id, mesh.skeleton.bones, await models(id));
    scene.add(gear.group);
    mixer.clipAction(clip).play();
    const kit = gear.kit.items;
    const lat = kit.has("lat-pulldown");
    const station = (kit.get("lat-pulldown") ||
      kit.get("tower") ||
      kit.get("dual-cable"))!;
    for (const tag of lat
      ? [""]
      : kit.has("dual-cable")
        ? ["_L", "_R"]
        : ["_L"]) {
      circuits++;
      const length: number[] = [],
        lift: number[] = [];
      const wheels = [
        "RearWheel",
        "FrontWheel",
        ...(lat ? [] : ["Outlet"]),
      ].map((k) => ({
        node: station.node(k + tag),
        last: new Quaternion(),
        spin: 0,
      }));
      let seam = 0,
        attachError = 0;
      for (let j = 0; j <= 96; j++) {
        mixer.setTime((j * clip.duration) / 96);
        const hook = station.node("Hook" + tag);
        const cable = station.node(lat ? "WireFront" : "Lead" + tag);
        const end = cable.localToWorld(lat ? v(0, -0.103) : v(0, 0, 0.108));
        const stem = hook.localToWorld(v(0, 0.081));
        const stack = station.point("Load" + tag);
        const rear = station
          .node("WireRear" + tag)
          .localToWorld(v(0, -(lat ? 1.468 : 1.333)));
        seam = Math.max(
          seam,
          end.distanceTo(stem),
          rear.distanceTo(stack.clone().add(v(0, 0.207))),
        );
        if (!lat) {
          const stationEnd = station
            .node("Vertical" + tag)
            .localToWorld(v(0, -0.583));
          const tangent = station.node("Outlet" + tag).localToWorld(v());
          tangent.z += 0.066 * Math.cos(station.root.rotation.y - Math.PI);
          tangent.x += 0.066 * Math.sin(station.root.rotation.y - Math.PI);
          seam = Math.max(seam, stationEnd.distanceTo(tangent));
        }
        const grip =
          kit.get(tag === "_L" ? "grip1" : "grip-1") ||
          kit.get("grip0") ||
          kit.get("grip") ||
          kit.get("row-v") ||
          kit.get("rope-double");
        if (grip)
          attachError = Math.max(
            attachError,
            grip.point("Attach").distanceTo(station.point("Attach" + tag)),
          );
        for (const wheel of wheels) {
          if (j) wheel.spin += wheel.last.angleTo(wheel.node.quaternion);
          wheel.last.copy(wheel.node.quaternion);
        }
        length.push(cable.getWorldPosition(v()).distanceTo(end));
        lift.push(stack.y);
      }
      expect(seam, id + " separación de cable").toBeLessThan(0.001);
      expect(attachError, id + " mosquetón").toBeLessThan(0.001);
      expect(Math.min(...length), id).toBeGreaterThan(0.01);
      const ratio =
        kit.has("dual-cable") || id === "single-arm-cable-lateral-raise"
          ? 2
          : 1;
      const residual = length.map((l, i) =>
        Math.abs(l - length[0] - ratio * (lift[i] - lift[0])),
      );
      expect(Math.max(...residual), id + " recorrido").toBeLessThan(0.002);
      expect(Math.max(...lift) - Math.min(...lift), id).toBeGreaterThan(0.066);
      expect(lift[0], id).toBeCloseTo(lift[96], 5);
      for (const w of wheels) expect(w.spin, id).toBeGreaterThan(1);
    }
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    gear.dispose();
  }
  expect(circuits).toBe(15);
});

it("desbloquea la Smith antes de bajar, mantiene los topes fijos y los discos en sus mangas", async () => {
  const { scene, mesh, mixer } = await rig();
  for (const id of [
    "smith-squat",
    "bench-press",
    "incline-bench-press",
    "romanian-deadlift",
    "single-leg-barbell-rdl",
    "hip-thrust",
  ] as const) {
    const { gear, clip } = bake(id, mesh.skeleton.bones, await models(id));
    scene.add(gear.group);
    mixer.clipAction(clip).play();
    const kit = gear.kit.items,
      rack = kit.get("smith");
    let y = 0;
    for (let j = 0; j < 60; j++) {
      mixer.setTime((clip.duration * j) / 60);
      for (const s of sides) {
        if (rack) {
          const carriage = rack.point("Carriage");
          if (!j) y = carriage.y;
          expect(carriage.z).toBeCloseTo(-0.119, 4);
          expect(rack.point("Safety_" + s).y).toBeCloseTo(0.52, 5);
          if (j === 4) expect(carriage.y).toBeCloseTo(y, 2);
          if (j === 33) expect(carriage.y).toBeLessThan(y - 0.38);
          if (carriage.y < y - 0.01)
            expect(Math.abs(rack.node("SmithBar").rotation.x)).toBeGreaterThan(
              0.55,
            );
        } else {
          const plate = kit.get("sleeve" + s)!;
          const delta = plate
            .point("Bore")
            .sub(kit.get("weight0")!.point("Load_" + s));
          expect(delta.x * s).toBeCloseTo(
            plate.id === "plate-45lb" ? 0.0255 : 0.0202,
            4,
          );
          expect(Math.hypot(delta.y, delta.z)).toBeLessThan(0.0001);
        }
      }
    }
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    gear.dispose();
  }
});

it("mantiene las plantas en el suelo, el escalón, el banco y la prensa según la fase", async () => {
  const { scene, mesh, mixer } = await rig();
  const pos = mesh.geometry.attributes.position;
  const soles = sides.map((s) =>
    Array.from({ length: pos.count }, (_, i) => i).filter(
      (i) => pos.getY(i) < 0.11 && pos.getX(i) * s > 0,
    ),
  );
  const p = v();
  for (const id of [
    "smith-squat",
    "lat-pulldown",
    "neutral-grip-lat-pulldown",
    "bench-press",
    "incline-dumbbell-press",
    "chest-supported-row",
    "bulgarian-split-squat",
    "standing-calf-raises",
    "seated-dumbbell-calf-raise",
    "leg-press",
    "leg-press-calf-raise",
    "hack-squat",
  ] as const) {
    const { gear, clip } = bake(id, mesh.skeleton.bones, await models(id));
    scene.add(gear.group);
    mixer.clipAction(clip).play();
    const board = gear.parts.find(
      (o) =>
        Math.abs(o.scale.x - 0.635) < 1e-6 ||
        Math.abs(o.scale.x - 0.711) < 1e-6,
    );
    const step = gear.parts.find((o) => Math.abs(o.scale.x - 0.544) < 1e-6);
    const pad = gear.kit.items.get("bench");
    let worst = 0;
    for (let j = 0; j < 25; j++) {
      mixer.setTime((clip.duration * j) / 25);
      scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      const inv = board?.matrixWorld.clone().invert();
      for (const [foot, indices] of soles.entries()) {
        let gap = Infinity;
        for (const i of indices) {
          mesh.applyBoneTransform(i, p.fromBufferAttribute(pos, i));
          if (board && inv) {
            p.applyMatrix4(inv);
            if (id === "hack-squat") {
              if (Math.abs(p.z) <= 0.5)
                gap = Math.min(gap, (p.y - 0.5) * board.scale.y);
            } else if (Math.abs(p.y) <= 0.5)
              gap = Math.min(gap, (-p.z - 0.5) * board.scale.z);
          } else if (step) {
            if (Math.abs(p.z - step.position.z) < step.scale.z / 2)
              gap = Math.min(gap, p.y - step.position.y - step.scale.y / 2);
          } else if (id === "bulgarian-split-squat" && foot === 1) {
            if (Math.abs(p.z - pad!.root.position.z) < 0.15)
              gap = Math.min(gap, p.y - pad!.point("Shoulders").y);
          } else gap = Math.min(gap, p.y);
        }
        worst = Math.max(worst, Math.abs(gap));
      }
    }
    expect(worst, id).toBeLessThan(0.004);
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    gear.dispose();
  }
});

it("comprueba asiento, respaldo, apoyo del pecho y paso de las barras respecto a la malla", async () => {
  const { scene, mesh, mixer } = await rig();
  const pos = mesh.geometry.attributes.position;
  const body = Array.from({ length: pos.count }, (_, i) => i).filter(
    (i) => Math.abs(pos.getX(i)) < 0.24 && pos.getY(i) > 0.3,
  );
  const q = v();
  for (const id of [
    "lat-pulldown",
    "neutral-grip-lat-pulldown",
    "seated-cable-row",
    "chest-supported-row",
    "seated-dumbbell-shoulder-press",
    "hip-thrust",
    "leg-extension",
    "smith-squat",
    "romanian-deadlift",
    "single-leg-barbell-rdl",
  ] as const) {
    const { gear, clip } = bake(id, mesh.skeleton.bones, await models(id));
    scene.add(gear.group);
    mixer.clipAction(clip).play();
    const kit = gear.kit.items;
    const bench = kit.get("bench");
    const lat = kit.get("lat-pulldown");
    const back =
      id === "hip-thrust" ||
      id === "chest-supported-row" ||
      id === "seated-dumbbell-shoulder-press";
    for (let j = 0; j < 13; j++) {
      mixer.setTime((clip.duration * j) / 13);
      scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      const hip = lat?.point("Hip");
      const bar =
        kit.get("smith")?.point("SmithBar") ??
        (kit.get("weight0")?.id === "barbell"
          ? kit.get("weight0")!.point("Root")
          : undefined);
      const grip =
        id === "lat-pulldown"
          ? lat!.point("Hook").add(v(0, -0.054))
          : undefined;
      const pad = bench
        ?.node(back ? "Back" : "Seat")
        .matrixWorld.clone()
        .invert();
      let distance = Infinity,
        clearance = Infinity;
      for (const i of body) {
        mesh.applyBoneTransform(i, q.fromBufferAttribute(pos, i));
        const axis = grip ?? bar;
        if (axis)
          clearance = Math.min(
            clearance,
            Math.hypot(axis.y - q.y, axis.z - q.z) - 0.014,
          );
        if (pos.getY(i) < 0.81) continue;
        if (hip && Math.abs(q.x) < 0.15 && Math.abs(q.z - hip.z) < 0.16)
          distance = Math.min(distance, q.y - hip.y);
        if (pad) {
          q.applyMatrix4(pad);
          if (
            Math.abs(q.x) < 0.14 &&
            Math.abs(q.z - (back ? -0.447 : 0.183)) < (back ? 0.419 : 0.158)
          )
            distance = Math.min(distance, q.y - 0.082);
        }
      }
      if (hip || pad)
        expect(Math.abs(distance), id + " apoyo").toBeLessThan(0.006);
      if (grip || bar) expect(clearance, id + " barra").toBeGreaterThan(-0.001);
    }
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    gear.dispose();
  }
});
