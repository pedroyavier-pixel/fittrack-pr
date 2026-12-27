// A demo build is isolated from the default production output and the user's account.
import { build, preview } from "vite";
import { execFileSync } from "node:child_process";
const outDir = ".qa/demo";
await build({ mode: "demo", build: { outDir } });
execFileSync(process.execPath, ["scripts/build-sw.mjs", outDir]);
const server = await preview({
  build: { outDir },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
server.printUrls();
