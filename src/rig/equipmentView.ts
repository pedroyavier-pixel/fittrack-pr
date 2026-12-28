import { Box3, Mesh, type Material } from "three";
import type { Equipment } from "./equipment";
import type { Frame } from "./studio";
import { v, type Point } from "./pose";

// Camera-space bounds of the stationary hardware. Compute once per change
// of exercise, not from a moving bar each frame (which would cause zoom).
export function equipmentView(kit: Equipment, frame: Frame) {
  const center = v(...frame.center);
  const corners: Point[] = [];
  const faded = new Map<Material, Material>();
  const cutaways: Array<{
    center: Point;
    parts: [Mesh, Material, Material][];
    active: boolean;
  }> = [];
  for (const item of kit.items.values()) {
    const station = ["lat-pulldown", "tower", "dual-cable", "smith"].includes(
      item.id,
    );
    if (!station && !["bench", "barbell"].includes(item.id)) continue;
    const bounds = new Box3().setFromObject(item.root, true);
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z])
          corners.push(v(x, y, z).sub(center));
    if (!station || item.id === "dual-cable") continue;
    const parts: [Mesh, Material, Material][] = [];
    // Keep the bar, cable end, grips, seat and rollers opaque. Only the
    // obstructing frame and weight stack fade on a direct line of sight.
    const names =
      item.id === "smith"
        ? ["G_Root", "G_Carriage", "Sleeve_1", "Sleeve_-1"]
        : item.id === "tower"
          ? ["G_Root", "Load_L", "Carriage_L", "WireRear_L", "Vertical_L"]
          : ["G_Root", "Load", "WireRear"];
    for (const name of names) {
      item.node(name).traverse((o) => {
        if (!(o instanceof Mesh) || Array.isArray(o.material)) return;
        let muted = faded.get(o.material);
        if (!muted) {
          muted = o.material.clone() as Material;
          muted.transparent = true;
          muted.depthWrite = false;
          muted.opacity = 0.13;
          faded.set(o.material, muted);
        }
        parts.push([o, o.material, muted]);
      });
    }
    const location =
      item.id === "smith"
        ? item.point("Safety_1")
        : item.point(item.id === "tower" ? "Load_L" : "Load");
    cutaways.push({ center: location, parts, active: false });
  }
  const right = v(),
    up = v(),
    offset = v();
  return {
    fit(target: Point, az: number, el: number, aspect: number) {
      const dx = Math.sin(az),
        dz = Math.cos(az),
        tilt = Math.sin(el);
      right.set(dz, 0, -dx);
      up.set(-dx * tilt, Math.cos(el), -dz * tilt);
      let x1 = -(frame.width || 1.75) / 2,
        x2 = -x1,
        y1 = -frame.height / 2,
        y2 = -y1;
      for (const corner of corners) {
        const x = right.dot(corner),
          y = up.dot(corner);
        x1 = Math.min(x1, x - 0.052);
        x2 = Math.max(x2, x + 0.052);
        y1 = Math.min(y1, y - 0.054);
        y2 = Math.max(y2, y + 0.054);
      }
      target
        .addScaledVector(right, (x1 + x2) / 2)
        .addScaledVector(up, (y1 + y2) / 2);
      for (const group of cutaways) {
        offset.copy(group.center).setY(0);
        const active =
          Math.abs(offset.dot(right)) < 0.335 &&
          (offset.x * dx + offset.z * dz > 0.3 ||
            (kit.items.has("smith") && Math.abs(dx) > 0.85));
        if (group.active !== active) {
          for (const [o, original, muted] of group.parts) {
            o.material = active ? muted : original;
            o.castShadow = !active;
          }
          group.active = active;
        }
      }
      return Math.max(y2 - y1, (x2 - x1) / aspect);
    },
    dispose() {
      for (const { parts } of cutaways)
        for (const [o, original] of parts) o.material = original;
      for (const m of faded.values()) m.dispose();
    },
  };
}
