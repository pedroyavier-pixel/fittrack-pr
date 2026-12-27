// Authoring only. Each action is independently importable in Blender.
// Keep the full archive OUTSIDE public/. The web viewer uses one GLB.
import { build } from "vite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SkinnedMesh, AnimationMixer, Vector3 } from "three";
import assert from "node:assert/strict";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const out = ".qa/FitTrack-GLB";
await mkdir(out, { recursive: true });
// Build an isolated local module with the same transforms as the app.
// It never starts a web server or connects to the account.
await build({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  build: {
    outDir: ".qa",
    emptyOutDir: false,
    ssr: true,
    rollupOptions: {
      input: ["bake", "body", "latStation", "hands"]
        .map((n) => "src/rig/" + n + ".ts")
        .concat([
          "src/data/training.ts",
          "src/data/conditioning.ts",
          "src/lib/exerciseLabel.ts",
        ]),
      output: {
        entryFileNames: "export/[name].mjs",
        chunkFileNames: "export/[name]-[hash].mjs",
      },
    },
  },
});
const { handShapes } = await import("../.qa/export/hands.mjs");
const { bake } = await import("../.qa/export/bake.mjs");
const { latStation } = await import("../.qa/export/latStation.mjs");
const { palette } = await import("../.qa/export/body.mjs");
const { label } = await import("../.qa/export/exerciseLabel.mjs");
const { exercises } = await import("../.qa/export/training.mjs");
const { cardioLabel } = await import("../.qa/export/conditioning.mjs");
const muscles = JSON.parse(await readFile("src/rig/muscles.json", "utf8"));
const data = JSON.parse(await readFile("src/rig/anatomy.json", "utf8"));
const regions = JSON.parse(await readFile("src/rig/regions.json", "utf8"));
const source = await readFile("public/rig/FitTrack.glb");
const buffer = source.buffer.slice(
  source.byteOffset,
  source.byteOffset + source.byteLength,
);
const loader = new GLTFLoader();
const exporter = new GLTFExporter();
const report = [];
for (const [id, description] of Object.entries(data)) {
  const { scene, animations } = await loader.parseAsync(buffer, "");
  const meshes = [];
  scene.traverse((o) => {
    if (o.isSkinnedMesh) meshes.push(o);
  });
  const skeleton = meshes[0].skeleton;
  const body = new SkinnedMesh(
    mergeGeometries(
      meshes.map((m) => m.geometry),
      true,
    ),
    meshes.map((m) => m.material),
  );
  body.name = "FitTrackBody";
  meshes[0].parent.add(body);
  body.bind(skeleton, meshes[0].bindMatrix);
  for (const mesh of meshes) {
    const mat = mesh.material;
    for (const type of ["primary", "secondary"]) {
      if (
        description[type].some(
          (k) =>
            regions[k] &&
            (description.side
              ? [regions[k][description.side]]
              : [regions[k].L, regions[k].R]
            ).includes(mat.name),
        )
      )
        mat.color.set(palette[type]);
    }
    mesh.removeFromParent();
  }
  let clip,
    misses = {},
    frame;
  if (id === "lat-pulldown") {
    handShapes(body)(new Set([1, -1]));
    latStation(scene);
    clip = animations[0];
  } else {
    for (const o of [...scene.children])
      if (!o.getObjectByName("pelvis")) o.removeFromParent();
    const result = bake(id, skeleton.bones);
    handShapes(body)(result.closed);
    clip = result.clip;
    frame = result.frame;
    misses = result.misses;
    scene.add(result.gear.group);
  }
  for (const track of clip.tracks)
    assert.ok(track.values.every(Number.isFinite), id);
  scene.updateMatrixWorld(true);
  const glb = await exporter.parseAsync(scene, {
    binary: true,
    animations: [clip],
    trs: true,
  });
  const check = await loader.parseAsync(glb, "");
  assert.equal(check.animations.length, 1);
  assert.equal(check.animations[0].tracks.length, clip.tracks.length);
  const rig = {};
  check.scene.traverse((o) => {
    if (o.isBone) rig[o.name] = o;
  });
  assert.equal(Object.keys(rig).length, 38);
  const mixer = new AnimationMixer(check.scene);
  mixer.clipAction(check.animations[0]).play();
  const angles = { elbow: [], knee: [] };
  for (let i = 0; i <= 60; i++) {
    mixer.setTime((clip.duration * i) / 60);
    for (const [k, links] of [
      ["elbow", ["upper_armL", "forearmL", "handL"]],
      ["knee", ["thighL", "shinL", "footL"]],
    ]) {
      const [a, b, c] = links.map((n) =>
        rig[n].getWorldPosition(new Vector3()),
      );
      angles[k].push(Math.round((a.sub(b).angleTo(c.sub(b)) * 180) / Math.PI));
    }
  }
  const range = (arr) => [Math.min(...arr), Math.max(...arr)];
  const e = exercises.find((x) => x.id === id);
  const name = e ? label(e) : cardioLabel(id);
  report.push({
    id,
    name,
    reference: e?.referenceUrl || e?.videoUrl,
    seconds: +clip.duration.toFixed(2),
    tracks: clip.tracks.length,
    elbow: range(angles.elbow),
    knee: range(angles.knee),
    maxReachErrorMm:
      id === "lat-pulldown"
        ? null
        : Math.round(Math.max(0, ...Object.values(misses)) * 1000),
    frame,
    ...description,
  });
  await writeFile(out + "/" + id + ".glb", new Uint8Array(glb));
}
await writeFile(out + "/catalogo.json", JSON.stringify(report, null, 2));
await writeFile(out + "/muscles.json", JSON.stringify(muscles, null, 2));
await writeFile(out + "/regions.json", JSON.stringify(regions, null, 2));
console.log(report.length, "GLB exportados y recargados");
