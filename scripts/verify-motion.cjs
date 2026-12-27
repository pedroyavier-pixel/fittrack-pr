// Run against the isolated demo only. No login or production requests.
require("node:fs").mkdirSync(".qa", { recursive: true });
const { chromium, webkit } = require("playwright"),
  { AxeBuilder } = require("@axe-core/playwright"),
  assert = require("node:assert/strict");
(async () => {
  const engine = process.argv[2] || "chrome",
    browser = await (engine === "chrome" ? chromium : webkit).launch(
      engine === "chrome" ? { channel: "chrome" } : {},
    ),
    ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "es-PR",
      timezoneId: "America/Puerto_Rico",
      isMobile: true,
    }),
    p = await ctx.newPage();
  p.setDefaultTimeout(4600);
  const click = (name) =>
    p
      .getByRole("button", { name, exact: typeof name === "string" })
      .filter({ visible: true })
      .first()
      .click();
  const shot = async (n) => {
    await p.waitForTimeout(360);
    await p.screenshot({ path: ".qa/" + engine + n + ".png" });
    if (engine === "chrome") {
      const ax = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      assert.deepEqual(
        ax.violations.map((v) => v.id),
        [],
      );
    }
  };
  p.on("pageerror", (e) => console.log("EXC", e.message.slice(0, 130)));
  try {
    await p.goto("http://127.0.0.1:4173/fittrack-pr/");
    await click("Entrenar");
    await click("Biblioteca de ejercicios");
    await shot("library");
    await p.getByRole("searchbox").fill("pallof");
    await p.locator(".library .line-item").first().click();
    await p.getByText("Demostración pendiente", { exact: true }).waitFor();
    await click("Volver a la biblioteca");
    await p.getByRole("searchbox").fill("sentadilla a silla");
    await p.locator(".library .line-item").first().click();
    await click("Ver técnica");
    await shot("chair");
    await click("Pantalla completa");
    await shot("cinema");
    await click("Salir de pantalla completa");
    await click("Cerrar biblioteca");
    await click("Hoy");
    await click("12 min");
    await click("Empezar");
    await p.locator("video").waitFor();
    const measure = await p.locator("video").evaluate(async (v) => {
      await v.play();
      v.playbackRate = 1;
      v.currentTime = v.duration - 0.2;
      const before = v.currentTime;
      await new Promise((r) => setTimeout(r, 710));
      return [before, v.currentTime, v.loop, v.muted];
    });
    assert.ok(measure[0] > measure[1] && measure[2] && measure[3]);
    console.log("loop", measure);
    await click("1× · Cambiar velocidad del video");
    await click("Pausar video");
    const result = await p.locator("video").evaluate(async (v) => {
      const t = v.currentTime;
      await new Promise((r) => setTimeout(r, 600));
      return [t, v.currentTime, v.playbackRate, v.paused];
    });
    assert.equal(result[0], result[1]);
    assert.equal(result[2], 0.5);
    console.log("paused", result);
    await click("Volver sin perder la sesión");
    const check = await p.evaluate(async () => {
      const inventory = await (await fetch("motion/credits.json")).json(),
        failed = [];
      const el = document.createElement("video");
      el.muted = true;
      el.playsInline = true;
      el.preload = "auto";
      document.body.appendChild(el);
      for (const [id, c] of Object.entries(inventory)) {
        const ok = await new Promise((resolve) => {
          const t = setTimeout(() => resolve(false), 4500);
          el.onloadeddata = () => {
            clearTimeout(t);
            resolve(
              el.duration > 1 &&
                Math.abs(el.duration - c.seconds) < 0.7 &&
                el.videoWidth === 720,
            );
          };
          el.onerror = () => {
            clearTimeout(t);
            resolve(false);
          };
          el.src = "motion/" + id + ".mp4";
          el.load();
        });
        if (!ok) failed.push(id);
      }
      el.remove();
      return [Object.keys(inventory).length, failed];
    });
    console.log("decoded", check);
    assert.deepEqual(check, [
      Object.keys(require("../src/data/motion.json")).length,
      [],
    ]);
  } catch (e) {
    console.log(
      "ERROR",
      e.message.slice(-480),
      (await p.locator("body").innerText()).slice(0, 100),
    );
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
