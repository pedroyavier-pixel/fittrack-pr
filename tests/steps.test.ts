import { it, expect } from "vitest";
import {
  validSteps,
  readSmall,
  digest,
} from "../supabase/functions/fittrack-steps/contract";
const now = Date.parse("2026-03-02T02:50:00Z");
const sample = {
  date: "2026-03-01",
  steps: 0,
  source: "ios_shortcuts",
  observed_at: "2026-03-01T22:49:00-04:00",
};
it("permite un total cero y la conciliación de ayer en Puerto Rico", () => {
  expect(validSteps(sample, now)).toBe(true);
  expect(
    validSteps(
      {
        ...sample,
        date: "2026-02-28",
        observed_at: new Date(now).toISOString(),
      },
      now,
    ),
  ).toBe(true);
  expect(validSteps({ ...sample, date: "2026-03-02" }, now)).toBe(false);
});
it("rechaza fecha imposible, futuro, datos personales extra, valores inválidos y lecturas antiguas", () => {
  for (const patch of [
    { date: "2026-02-29" },
    { date: "2026-02-10" },
    { observed_at: "2026-03-01T23:49:00-04:00" },
    { observed_at: "2026-03-01T22:49:00" },
    { user_id: "no" },
    { source: "manual" },
    { steps: "7" },
    { steps: NaN },
    { steps: 1.25 },
    { steps: 200001 },
    { steps: -1 },
  ])
    expect(validSteps({ ...sample, ...patch }, now)).toBe(false);
});
it("limita el cuerpo aun sin cabecera de longitud", async () => {
  const req = (body: string) =>
    new Request("https://example.invalid/", { method: "POST", body });
  expect(await readSmall(req(JSON.stringify(sample)))).toEqual(sample);
  await expect(readSmall(req(" ".repeat(1025) + "{}"))).rejects.toThrow();
  expect(await digest("synthetic")).toMatch(/^[a-f0-9]{64}$/);
});
