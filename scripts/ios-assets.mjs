import { existsSync } from "node:fs";
import { readFile, readdir, unlink } from "node:fs/promises";
import { resolve } from "node:path";
const dir = resolve("ios/Web");
const html = await readFile(resolve(dir, "index.html"), "utf8");
if (
  !html.includes("Content-Security-Policy") ||
  !html.includes('src="/assets/') ||
  html.includes("/fittrack-pr/")
)
  throw Error("Comprueba la ruta y la política de seguridad de iOS.");
for (const path of [
  "FitTrack-Descanso.shortcut",
  "manifest.webmanifest",
  "sw.js",
]) {
  if (existsSync(resolve(dir, path))) await unlink(resolve(dir, path));
}
const { writeFile } = await import("node:fs/promises");
await writeFile(
  resolve(dir, "index.html"),
  html.replace(/<link rel="manifest"[^>]*>/, ""),
);
const models = await readdir(resolve(dir, "equipment/glb"));
if (!existsSync(resolve(dir, "rig/FitTrack.glb")) || models.length < 27)
  throw Error("Faltan los modelos 3D.");
for (const name of await readdir(resolve(dir, "assets"))) {
  if (!name.endsWith(".js")) continue;
  const source = await readFile(resolve(dir, "assets", name), "utf8");
  if (/local-synthetic-v2|demo-only|sb_secret_|BEGIN PRIVATE KEY/.test(source))
    throw Error(
      "No se debe incluir una cuenta de prueba ni secretos en " + name,
    );
}
console.log("Recursos de iPhone listos ·", models.length, "equipos");
