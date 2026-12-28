import { anatomy } from "./catalog";
import type { EquipmentId } from "./equipmentList";
export const equipmentUrl = (id: EquipmentId) =>
  import.meta.env.BASE_URL + "equipment/glb/" + id + ".glb?v=1";
export const modelUrl = import.meta.env.BASE_URL + "rig/FitTrack.glb?v=4";
export const cacheName = "ft-rig-v3";
export const poster = (id: string) =>
  anatomy(id)
    ? import.meta.env.BASE_URL + "rig/poses/" + id + ".webp"
    : undefined;
