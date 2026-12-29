// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { exercises } from "../src/data/training";
import {
  cardioActivities,
  cardioLabel,
  savedCardioLabel,
} from "../src/data/conditioning";
import { label, spanishNames } from "../src/lib/exerciseLabel";
import { clearDeviceData } from "../src/lib/deviceData";
import { browserPolicy } from "../scripts/browser-policy";

describe("Nombres visibles", () => {
  it("usa los 73 nombres del catálogo incluso con sesiones en español", () => {
    const ids = new Set<string>();
    for (const e of exercises) {
      ids.add(e.id);
      const saved = { id: e.id, name: spanishNames[e.id] };
      expect(saved.name).toBeTruthy();
      expect(label(saved)).toBe(e.name);
      expect(saved.name).not.toEqual(e.name);
    }
    for (const id of [...cardioActivities.map((a) => a.id), "mobility"]) {
      ids.add(id);
      expect(spanishNames[id]).toBeTruthy();
      expect(savedCardioLabel(id, spanishNames[id])).toBe(cardioLabel(id));
      expect(cardioLabel(id)).not.toBe(spanishNames[id]);
    }
    expect(ids.size).toBe(73);
    expect(label({ id: "dumbbell-row", name: "Remo con mancuerna" })).toBe(
      "Dumbbell Row",
    );
    expect(label({ id: "lat-pulldown", name: "Jalón" })).toBe("Lat Pulldown");
    expect(label({ id: "custom", name: "Mi variante" })).toBe("Mi variante");
    expect(savedCardioLabel("other", "Mi actividad")).toBe("Mi actividad");
  });
});

describe("Privacidad en el dispositivo", () => {
  afterEach(() => localStorage.clear());
  it("retira solo los datos de la cuenta saliente", () => {
    for (const key of [
      "fittrack-v1:a",
      "ft-steps:a",
      "ft-push:a",
      "ft-push:a:test",
      "fittrack-rest:a",
      "ft-clock-auto:a",
      "fittrack:home:a",
      "fittrack-v1:b",
    ]) {
      localStorage.setItem(key, JSON.stringify({ queue: [] }));
    }
    clearDeviceData("a");
    expect(Object.keys(localStorage)).toEqual(["fittrack-v1:b"]);
  });
  it("preserva cambios desconectados ante una caducidad imprevista", () => {
    const raw = JSON.stringify({ queue: [{ revision: 1 }] });
    localStorage.setItem("fittrack-v1:a", raw);
    clearDeviceData("a");
    expect(localStorage.getItem("fittrack-v1:a")).toBe(raw);
  });
});

describe("Compilación pública", () => {
  const origin = "https://fittrack.example";
  it("restringe scripts y conexiones al origen y proyecto configurados", () => {
    const p = browserPolicy(origin, "sb_publishable_test").split("; ");
    expect(p).toContain("script-src 'self'");
    expect(p).toContain("base-uri 'none'");
    expect(p).toContain(
      "connect-src 'self' blob: https://fittrack.example wss://fittrack.example",
    );
  });
  it("falla antes de incluir credenciales de servidor u orígenes inseguros", () => {
    expect(() => browserPolicy(origin, "sb_secret_test")).toThrow();
    expect(() =>
      browserPolicy(origin, "x.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.y"),
    ).toThrow();
    expect(() => browserPolicy("http://fittrack.example")).toThrow();
    expect(() => browserPolicy(origin + "/api?data=extra")).toThrow();
  });
});
