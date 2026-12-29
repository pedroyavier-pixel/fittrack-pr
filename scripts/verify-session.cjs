// Prueba de la compilación demo local con cuentas de muestra.
const { chromium, webkit, devices } = require("playwright");
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const base = process.env.URL || "http://127.0.0.1:4174/fittrack-pr/";
assert(new URL(base).hostname === "127.0.0.1");
const engine = process.argv[2] || "webkit";
const width = Number(process.argv[3]) || 390;
mkdirSync(".qa", { recursive: true });

(async () => {
  const browser =
    engine === "webkit"
      ? await webkit.launch()
      : await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({
    ...devices["iPhone 14"],
    viewport: { width, height: 844 },
    locale: "es-PR",
    timezoneId: "America/Puerto_Rico",
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const btn = (name) =>
    page
      .getByRole("button", { name, exact: typeof name === "string" })
      .filter({ visible: true })
      .first();
  const click = (name) => btn(name).click();
  const nav = (name) =>
    page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("button", { name, exact: true })
      .click();
  const access = page.locator(".session-access");
  const snapshot = async (name) => {
    await page.waitForTimeout(250);
    await page.screenshot({
      path: ".qa/check-" + engine + width + "-" + name + ".png",
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      "desbordamiento en " + name,
    );
  };
  const cache = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("fittrack-v1:local-synthetic-v2")).rows,
    );
  const current = async () =>
    (await cache()).workout_sessions.find((s) => s.data.exercises.length);
  try {
    await page.goto(base);
    await btn("Empezar").waitFor();
    await page.locator(".durations button").filter({ hasText: "30" }).click();
    assert.match(
      await page.locator(".volume-line").textContent(),
      /2 series por ejercicio/,
    );
    await page.locator(".durations button").filter({ hasText: "45" }).click();
    assert.match(
      await page.locator(".volume-line").textContent(),
      /3 series por ejercicio/,
    );
    await snapshot("inicio");
    await click("Empezar");
    await page.getByLabel("Peso serie 1", { exact: true }).fill("18");
    await click("Confirmar serie 1");
    await btn("Deshacer serie 1").waitFor();
    const started = await current();
    await page.locator(".clock-setup > summary").click();
    const link = page.getByRole("link", { name: /Iniciar en Reloj/ });
    assert.match(
      await link.getAttribute("href"),
      /^shortcuts:\/\/run-shortcut\?name=FitTrack%20Descanso&input=text&text=[0-9]+$/,
    );
    await link.scrollIntoViewIfNeeded();
    await snapshot("atajo");
    const auto = page.getByRole("switch", {
      name: "Iniciar al confirmar una serie",
    });
    assert.equal(await auto.isChecked(), false);
    await auto.check();
    await snapshot("automatico");
    await page.locator(".clock-setup > summary").click();
    await click("+15 s");
    assert.equal(
      (await current()).data.restUntil,
      started.data.restUntil + 15000,
    );
    await btn(/^Siguiente ejercicio/).evaluate((el) =>
      el.scrollIntoView({ block: "center" }),
    );
    await snapshot("siguiente");
    assert(
      (await btn(/^Siguiente ejercicio/).boundingBox()).y <
        (await btn(/^Finalizar entrenamiento/).boundingBox()).y,
    );
    await click(/^Siguiente ejercicio/);
    await page
      .getByRole("heading", { name: "Seated Cable Row", exact: true })
      .waitFor();
    await page.getByLabel("Peso serie 1", { exact: true }).fill("33");
    await click("Volver sin perder la sesión");
    await nav("Comidas");
    assert.match(await access.textContent(), /Descanso/);
    await snapshot("comidas");
    await page.reload();
    await access.waitFor();
    assert.equal(
      (await current()).data.restUntil,
      started.data.restUntil + 15000,
    );
    await nav("Ajustes");
    await page.locator(".clock-setup > summary").click();
    assert.equal(await auto.isChecked(), true);
    await snapshot("ajustes-reloj");
    // No abrir aplicaciones externas en el ordenador de pruebas.
    await auto.uncheck();
    await access.click();
    assert.equal(
      await page.getByLabel("Peso serie 1", { exact: true }).inputValue(),
      "33",
    );
    await click("Confirmar serie 1");
    await btn("Deshacer serie 1").waitFor();
    await click(/^Finalizar entrenamiento/);
    await page.locator(".session-result").waitFor();
    const closed = await current();
    assert(closed.data.finishedAt && !closed.data.restUntil);
    await nav("Progreso");
    await access.click();
    await btn("Reanudar").waitFor();
    await snapshot("editar");
    await page.getByLabel("Peso serie 1", { exact: true }).fill("35");
    await click("Actualizar serie 1");
    await btn("Deshacer serie 1").waitFor();
    await click("Volver al registro");
    const fixed = await current();
    assert.equal(fixed.data.finishedAt, closed.data.finishedAt);
    assert.equal(fixed.data.elapsedSeconds, closed.data.elapsedSeconds);
    assert.equal(
      (await cache()).workout_sets.filter((x) => x.session_id === started.id)
        .length,
      2,
    );
    await page.reload();
    await access.click();
    assert.equal(
      await page.getByLabel("Peso serie 1", { exact: true }).inputValue(),
      "35",
    );
    await click("Reanudar");
    await btn("Pausar sesión").waitFor();
    const resumed = await current();
    assert.equal(resumed.id, started.id);
    assert.equal(resumed.local_date, started.local_date);
    assert.equal(resumed.data.finishedAt, null);
    assert(!resumed.data.restUntil);
    assert.deepEqual(errors, []);
    console.log(
      engine,
      width,
      "PASS · descanso, siguiente, 3 series, editar y reanudar sin duplicar",
    );
  } catch (e) {
    console.log(
      e.message.slice(0, 480),
      errors,
      (await page.locator("body").innerText()).slice(0, 290),
    );
    await page.screenshot({
      path: ".qa/check-" + engine + width + "-error.png",
    });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
