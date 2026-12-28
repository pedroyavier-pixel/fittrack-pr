// Offline derivative of the supplied dual station for single-cable exercises.
// Keep whole connected parts, including the feet, and compact the buffers.
import { readFile, writeFile } from "node:fs/promises";
import { BufferAttribute, BufferGeometry, Box3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const dir = "public/equipment/glb/";
const input = new Uint8Array(await readFile(dir + "dual-cable.glb"));
const { scene, animations } = await new GLTFLoader().parseAsync(
  input.buffer,
  "",
);
const root = scene.getObjectByName("Root");
for (const node of [...root.children]) {
  if (node.name.endsWith("_R")) node.removeFromParent();
}
function split(src) {
  const positions = src.getAttribute("position");
  const indices = src.index.array;
  const parents = Array.from({ length: positions.count }, (_, i) => i);
  function find(i) {
    while (i !== parents[i]) i = parents[i] = parents[parents[i]];
    return i;
  }
  const points = new Map();
  for (let i = 0; i < positions.count; i++) {
    const key = new Vector3()
      .fromBufferAttribute(positions, i)
      .toArray()
      .join(",");
    if (points.has(key)) parents[i] = points.get(key);
    points.set(key, i);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const first = find(indices[i]);
    parents[find(indices[i + 1])] = first;
    parents[find(indices[i + 2])] = first;
  }
  const bounds = new Map();
  for (let i = 0; i < positions.count; i++) {
    const id = find(i);
    if (!bounds.has(id)) bounds.set(id, new Box3());
    bounds
      .get(id)
      .expandByPoint(new Vector3().fromBufferAttribute(positions, i));
  }
  const remap = new Map(),
    compact = [];
  for (const i of indices) {
    const { min, max } = bounds.get(find(i));
    if (
      min.x < 0.62 ||
      (min.x < 0.72 && max.y > 2.15 && max.z < -0.055 && min.z > -0.3)
    )
      continue;
    if (!remap.has(i)) remap.set(i, remap.size);
    compact.push(remap.get(i));
  }
  const geo = new BufferGeometry();
  for (const [key, attr] of Object.entries(src.attributes)) {
    const size = attr.itemSize,
      arr = new attr.array.constructor(remap.size * size);
    for (const [i, j] of remap)
      for (let k = 0; k < size; k++)
        arr[j * size + k] = attr.array[i * size + k];
    geo.setAttribute(key, new BufferAttribute(arr, size, attr.normalized));
  }
  geo.setIndex(compact);
  return geo;
}
for (const mesh of [...root.getObjectByName("G_Root").children]) {
  mesh.geometry = split(mesh.geometry);
  if (!mesh.geometry.index.count) mesh.removeFromParent();
}
const result = await new GLTFExporter().parseAsync(scene, {
  binary: true,
  animations: animations.filter((c) => c.name.endsWith("_L")),
});
await writeFile(dir + "tower.glb", new Uint8Array(result));
console.log("Torre", result.byteLength, "bytes de", input.length);
