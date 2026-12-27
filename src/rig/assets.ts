import { anatomy } from "./catalog";
export const modelUrl = import.meta.env.BASE_URL + "rig/FitTrack.glb?v=4";
export const cacheName = "ft-rig-v3";
export const poster = (id: string) =>
  anatomy(id)
    ? import.meta.env.BASE_URL + "rig/poses/" + id + ".webp"
    : undefined;
