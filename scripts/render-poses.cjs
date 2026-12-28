// Render the real skinned model on the local Vite demo. No camera input,
// private workout history, third-party media or remote service is used.
const { chromium } = require("playwright");
const fs = require("node:fs");
const list = require("../src/rig/anatomy.json");
const url = "http://127.0.0.1:5179/fittrack-pr/render-poses.html";
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.route(url, (r) =>
      r.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>FitTrack</title>",
      }),
    );
    await page.goto(url);
    await page.evaluate(async () => {
      const { openStudio } = await import("./src/rig/studio.ts");
      window.canvas = document.createElement("canvas");
      window.studio = await openStudio(canvas);
    });
    fs.mkdirSync("public/rig/poses", { recursive: true });
    for (const id of Object.keys(list)) {
      const data = await page.evaluate(async (id) => {
        const duration = await studio.select(id);
        studio.draw(
          duration *
            (id === "lat-pulldown"
              ? 0.256
              : id.includes("press")
                ? 0.192
                : 0.344),
          "guide",
          424,
          424,
          1,
          0,
          1,
        );
        return canvas.toDataURL("image/webp", 0.88);
      }, id);
      if (!data.startsWith("data:image/webp;")) throw Error(id);
      fs.writeFileSync(
        "public/rig/poses/" + id + ".webp",
        Buffer.from(data.split(",")[1], "base64"),
      );
    }
    await page.evaluate(() => studio.dispose());
  } finally {
    await browser.close();
  }
})();
