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
      viewport: { width: Number(process.env.WIDTH || 390), height: 844 },
      locale: "es-PR",
      timezoneId: "America/Puerto_Rico",
      isMobile: true,
    }),
    p = await ctx.newPage();
  p.setDefaultTimeout(11000);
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
        ax.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        [],
      );
    }
  };
  p.on("pageerror", (e) => console.log("EXC", e.message.slice(0, 130)));
  const model = p.locator('canvas[data-ready="true"]').first();
  const position = p.getByRole("slider", {
    name: "Posición de la demostración",
  });
  const errors = [];
  const equipmentRequests = new Set();
  p.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.includes("/equipment/glb/"))
      equipmentRequests.add(path.split("/").pop());
  });
  let bridge;
  p.on("pageerror", (err) => errors.push(err.message));
  try {
    const base = process.env.URL || "http://127.0.0.1:4173/fittrack-pr/";
    assert.ok(base.startsWith("http://127.0.0.1:"));
    // A disposable loopback origin lets WebKit lose its real server.
    // Its "offline" switch also cancels the navigation to the service worker.
    let url = base;
    if (engine === "webkit") {
      const http = require("node:http");
      bridge = http.createServer(async (req, res) => {
        try {
          const asset = new URL(req.url, base);
          if (
            asset.origin !== new URL(base).origin ||
            !asset.href.startsWith(base)
          )
            throw Error();
          const body = await fetch(asset);
          res.writeHead(body.status, {
            "content-type":
              body.headers.get("content-type") || "application/octet-stream",
            "cache-control": "no-store",
          });
          res.end(Buffer.from(await body.arrayBuffer()));
        } catch {
          res.writeHead(404);
          res.end();
        }
      });
      await new Promise((r) => bridge.listen(0, "127.0.0.1", r));
      url = base.replace(
        ":" + new URL(base).port + "/",
        ":" + bridge.address().port + "/",
      );
    }
    await p.goto(url);
    await p.locator(".home-stats").waitFor();
    assert.equal(await p.locator(".intro-bars button").count(), 4);
    await shot("3d-home");
    await click("8 sem.");
    assert.equal(await p.locator(".intro-bars button").count(), 8);
    await click("Series");
    await p.locator(".intro-bars button").nth(4).click();
    await p.reload();
    await p.locator(".stat-tabs [aria-pressed=true]").waitFor();
    assert.equal(
      await p.locator(".stat-tabs [aria-pressed=true]").textContent(),
      "Series",
    );
    await click("Fuerza");
    await click("Entrenar");
    await click("Biblioteca de ejercicios");
    assert.equal(await p.locator(".library .line-item").count(), 59);
    await click("Cardio y movilidad");
    assert.equal(await p.locator(".library .line-item").count(), 14);
    await p.locator(".library .line-item").first().click();
    await model.waitFor();
    await click("Volver a la biblioteca");
    await click("Fuerza");
    const search = p.getByRole("searchbox");
    for (const query of ["Dumbell Row", "remo con mancuerna"]) {
      await search.fill(query);
      await p.locator(".library .line-item").getByText("Dumbbell Row", { exact: true }).waitFor();
    }
    await search.fill("jalón al pecho");
    await p.locator(".library .line-item").getByText("Lat Pulldown", { exact: true }).waitFor();
    await p.locator(".library .line-item").first().click();
    await model.waitFor();
    assert.deepEqual(
      [...equipmentRequests],
      ["lat-pulldown.glb"],
      "Solo debe pedirse el equipo del jalón",
    );
    await click("Ver técnica");
    await click("Pausar demostración");
    await click(/Cámara lenta/);
    const t = await position.inputValue();
    await p.waitForTimeout(320);
    assert.equal(await position.inputValue(), t);
    await click("Perfil");
    await click("Frente");
    await click("Espalda");
    await click("Músculos");
    await click("Músculos");
    await click("Acercar modelo");
    await click("Alejar modelo");
    await position.focus();
    await p.keyboard.press("End");
    await click("Reproducir demostración");
    await p.waitForTimeout(640);
    const played = Number(await position.inputValue());
    assert.ok(played > 0 && played < 0.14, "cámara lenta y bucle " + played);
    await click("Pausar demostración");
    await position.evaluate((el) => {
      el.valueAsNumber = 0.252;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("Pantalla completa");
    await shot("3d-full");
    await click("Salir de pantalla completa");
    await shot("3d-lat");
    await click("Cerrar biblioteca");
    await click("Hoy");
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await click(/Descargar biblioteca/);
    await p.getByText("Biblioteca 3D lista sin conexión.").waitFor();
    const cached = await p.evaluate(async () => {
      const names = await caches.keys();
      return Promise.all(
        names.map(async (n) => [
          n,
          (await (await caches.open(n)).keys()).length,
        ]),
      );
    });
    console.log("cache", cached);
    assert.ok(cached.some(([k, n]) => k === "ft-rig-v3" && n === 21));
    const files = await p.evaluate(async () =>
      (await (await caches.open("ft-rig-v3")).keys()).map((req) =>
        new URL(req.url).pathname.split("/").pop(),
      ),
    );
    for (const name of [
      "smith",
      "tower",
      "bench",
      "dual-cable",
      "lat-pulldown",
      "barbell",
      "rope-double",
    ])
      assert.ok(files.includes(name + ".glb"), name);
    assert.equal(files.includes("kettlebell.glb"), false);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    if (bridge) {
      bridge.closeAllConnections();
      await new Promise((r) => bridge.close(r));
    } else await ctx.setOffline(true);
    await p.reload();
    await click("Empezar");
    await model.waitFor();
    await shot("3d-training");
    await click("Confirmar serie 1");
    await p.getByRole("button", { name: "Deshacer serie 1" }).first().waitFor();
    await click("Volver sin perder la sesión");
    await p.reload();
    await click("Continuar");
    await model.waitFor();
    await p.getByRole("button", { name: "Deshacer serie 1" }).first().waitFor();
    assert.equal(await p.locator("video").count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine, "3D, interfaz y registro sin conexión verificados");
  } catch (err) {
    console.error(err.message.slice(0, 590));
    console.error(
      (
        await p
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 220),
    );
    process.exitCode = 1;
  } finally {
    if (bridge?.listening) bridge.close();
    await browser.close();
  }
})();
