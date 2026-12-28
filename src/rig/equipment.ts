import * as T from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { assetsFor, type EquipmentId } from "./equipmentList";
import type { MotionId } from "./catalog";
import { clamp, v, X, type Point } from "./pose";

export type Models = Map<EquipmentId, GLTF>;
export async function loadEquipment(
  id: MotionId,
  read: (part: EquipmentId) => Promise<ArrayBuffer>,
) {
  const loader = new GLTFLoader();
  const models: Models = new Map();
  await Promise.all(
    assetsFor(id).map(async (part) => {
      const data = await read(part);
      models.set(part, await loader.parseAsync(data, ""));
    }),
  );
  return models;
}

// Each instance is bound in isolation. Sample the original authored clips
// while baking, then play the resulting tracks on the athlete's clock.
export class Apparatus {
  readonly root: T.Group;
  private nodes = new Map<string, T.Object3D>();
  private mixer?: T.AnimationMixer;
  private controls = new Map<string, T.AnimationAction>();
  readonly moving = new Set<T.Object3D>();
  constructor(
    readonly id: EquipmentId,
    gltf: GLTF,
    prefix: string,
  ) {
    this.root = gltf.scene.clone();
    this.mixer = new T.AnimationMixer(this.root);
    let n = 0;
    this.root.traverse((o) => {
      const name = o.name;
      if (name) this.nodes.set(name, o);
      o.name = prefix + (name || "part") + "_" + n++;
      if (o instanceof T.Mesh) {
        o.castShadow = o.receiveShadow = true;
        // A dark 8 mm wire disappears against the small player's backdrop.
        if (o.material.name === "Cable") o.material.color.set(0xa7b4c4);
      }
    });
    this.moving.add(this.root);
    for (const source of gltf.animations) {
      const clip = source.clone();
      for (const track of clip.tracks) {
        const [name, property] = track.name.split(".");
        const node = this.node(name);
        this.moving.add(node);
        track.name = node.name + "." + property;
      }
      const a = this.mixer.clipAction(clip);
      a.paused = true;
      this.controls.set(source.name, a);
    }
  }
  node(name: string) {
    const obj = this.nodes.get(name);
    if (!obj) throw Error(this.id + " · " + name);
    return obj;
  }
  point(name: string) {
    return this.node(name).getWorldPosition(v());
  }
  travel(name: string, ratio: number) {
    const a = this.controls.get(name);
    if (!a || !Number.isFinite(ratio)) throw Error(this.id + " · " + name);
    a.time =
      (a.getClip().duration * Math.acos(1 - 2 * clamp(ratio))) / (2 * Math.PI);
    a.play();
    this.mixer!.update(0);
    return this;
  }
  place(at: Point, axis = X) {
    this.root.position.copy(at);
    this.root.quaternion.setFromUnitVectors(X, axis.clone().normalize());
    return this;
  }
  release() {
    // Drop the temporary mixer without restoring bind poses. Fixed settings
    // (pins, seat, support angle) stay in the scene as static transforms.
    this.mixer = undefined;
    this.controls.clear();
  }
}

export class Equipment {
  readonly items = new Map<string, Apparatus>();
  readonly moving = new Set<T.Object3D>();
  constructor(
    private group: T.Group,
    private models: Models,
  ) {}
  get(id: EquipmentId, key: string = id, parent: T.Object3D = this.group) {
    let part = this.items.get(key);
    if (!part) {
      const source = this.models.get(id);
      if (!source) throw Error("Falta el equipo " + id);
      part = new Apparatus(id, source, "Gear_" + this.items.size + "_");
      this.items.set(key, part);
      parent.add(part.root);
      for (const o of part.moving) this.moving.add(o);
    }
    return part;
  }
  variant(kind: "plate" | "dumbbell") {
    const id = [...this.models.keys()].find((k) => k.startsWith(kind + "-"));
    if (!id) throw Error("Falta variante de " + kind);
    return id;
  }
  dispose() {
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>();
    for (const part of this.items.values()) {
      part.release();
      part.root.traverse((o) => {
        if (o instanceof T.Mesh) {
          geometries.add(o.geometry);
          for (const mat of [o.material].flat()) materials.add(mat);
        }
      });
    }
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    this.items.clear();
    this.moving.clear();
    this.models.clear();
  }
}
