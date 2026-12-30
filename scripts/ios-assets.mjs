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
// Solo la app de iPhone fija la escala en WebKit. La web conserva el zoom
// mediante los controles del navegador y el teclado.
const viewport = "width=device-width, initial-scale=1, viewport-fit=cover";
if (!html.includes(viewport))
  throw Error("Revisa la escala de la app de iPhone.");
await writeFile(
  resolve(dir, "index.html"),
  html
    .replace(/<link rel="manifest"[^>]*>/, "")
    .replace(
      viewport,
      viewport + ", minimum-scale=1, maximum-scale=1, user-scalable=no",
    ),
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
