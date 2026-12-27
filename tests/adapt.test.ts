// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from "vitest";
import { FitStore, type Row } from "../src/lib/store";
import { shiftDate, prDate, weekday } from "../src/lib/time";
import { goals, initialize, profile } from "../src/lib/model";
import {
  available,
  complete,
  launch,
  moveDay,
  patchProfile,
  planOn,
  prepare,
  progression,
  sessionGear,
  targetDays,
  weekCount,
} from "../src/lib/session";
import { comparable, propose } from "../src/components/Insights";
import { stepStatus, stepsFor } from "../src/components/Steps";
import { rules, reviewInfo } from "../src/lib/evidence";
import { exercises, type WorkoutDay } from "../src/data/training";
import clips from "../src/data/motion.json";
import credits from "../legacy/motion/credits.json";
vi.mock("../src/lib/client", () => ({
  supabase: {},
  projectUrl: "https://example.invalid",
}));
const day = prDate(),
  day2 = shiftDate(day, 1),
  day3 = shiftDate(day, 2);
let s: FitStore;
const fixture: WorkoutDay = {
  day: weekday(day),
  title: "Fuerza A",
  exerciseIds: [
    "leg-press",
    "incline-dumbbell-press",
    "seated-cable-row",
    "dumbbell-rdl",
  ],
  type: "strength",
  walkMinutes: 0,
};
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: false,
  });
  s = new FitStore("test-new");
  s.hydrated = true;
  initialize(s);
  for (let i = 0; i < 7; i++)
    s.save("workout_plans", {
      ...fixture,
      day: weekday(shiftDate(day, i)),
      title: i === 0 ? "Fuerza A" : i === 2 ? "Fuerza B" : "Recuperación",
      type: i === 0 || i === 2 ? "strength" : "rest",
      exerciseIds: i === 0 || i === 2 ? fixture.exerciseIds : [],
      cardio: [
        { kind: "walk", minutes: 10 },
        { kind: "rope", minutes: 4 },
        { kind: "swim", minutes: 4 },
      ],
    });
});
it("preserva la secuencia, la meta y las sesiones previas al intercambiar fechas", () => {
  patchProfile(s, { trainingPrefs: { rotate: true } });
  expect(targetDays(s)).toHaveLength(2);
  moveDay(s, day, day2);
  expect(planOn(s, day).type).toBe("rest");
  expect(planOn(s, day2).title).toBe("Fuerza A");
  const r = s.save(
    "workout_sessions",
    { plan: planOn(s, day2), endedAt: new Date().toISOString() },
    { local_date: day2 },
  );
  expect(complete(r)).toBe(true);
  expect(weekCount(s, day2)).toBe(1);
  expect(planOn(s, day3).title).toBe("Fuerza B");
  expect(() => moveDay(s, day2, day3)).toThrow();
});
it("no convierte sesiones incompletas, pasos ni cardio aislado en fuerza", () => {
  s.save(
    "workout_sessions",
    { plan: fixture, endedAt: "end", strengthComplete: false },
    { local_date: day },
  );
  s.save(
    "workout_sessions",
    { plan: { type: "cardio" }, endedAt: "end" },
    { local_date: day },
  );
  patchProfile(s, { manualSteps: { [day]: 700 } });
  expect(weekCount(s, day)).toBe(0);
  s.save(
    "workout_sessions",
    { externalStrength: true, endedAt: "end" },
    { local_date: day },
  );
  expect(weekCount(s, day)).toBe(1);
});
it("filtra equipo y preferencias de casa, también al sustituir", () => {
  patchProfile(s, {
    personalization: { equipment: "dumbbells" },
    trainingPrefs: { place: "Casa", avoid: ["goblet-squat"] },
  });
  const prepared = prepare(s, fixture, 35);
  expect(prepared.exercises.map((e) => e.id)).toEqual([
    "chair-squat",
    "push-ups",
    "dumbbell-row",
    "dumbbell-rdl",
  ]);
  expect(prepared.exercises.every((e) => available(e, sessionGear(s)))).toBe(
    true,
  );
  patchProfile(s, { trainingPrefs: { place: "Parque" } });
  expect(prepare(s, fixture, 25).exercises.map((e) => e.id)).toEqual([
    "bodyweight-reverse-lunge",
    "push-ups",
    "glute-bridge",
  ]);
});
it("respeta restricciones de impacto y señales de alarma", () => {
  patchProfile(s, { trainingPrefs: { impact: "Sin saltos" } });
  expect(planOn(s, day).cardio?.map((c) => c.kind)).toEqual(["walk"]);
  patchProfile(s, { trainingPrefs: { alarm: true } });
  expect(planOn(s, day).exerciseIds).toHaveLength(0);
  expect(() => launch(s, day, prepare(s, fixture, 25))).toThrow();
});
it("incluye calentamiento, cambios de estación y descansos en la reentrada", () => {
  const w = prepare(s, fixture, 45, true);
  expect(w.exercises.every((e) => e.sets <= 2)).toBe(true);
  expect(w.seconds).toBe(
    w.warmup +
      w.exercises.reduce(
        (t, e) => t + 45 + e.sets * 45 + (e.sets - 1) * w.rest,
        0,
      ),
  );
  expect(prepare(s, fixture, 6).seconds).toBeLessThanOrEqual(360);
  expect(prepare(s, fixture, NaN).exercises).toHaveLength(0);
});
it("no añade metas heredadas ni sustituye metas actuales", () => {
  expect(goals(s)).toMatchObject({ trackingEnabled: false, kcal: 0 });
  s.save(
    "user_goals",
    { trackingEnabled: true, kcal: 1950 },
    { id: s.list("user_goals")[0].id },
  );
  initialize(s);
  expect(goals(s).kcal).toBe(1950);
});
it("separa filas y cola aun si aparece una fila ajena en el caché", () => {
  localStorage.setItem("fittrack-v1:another", localStorage.getItem(s.key)!);
  const other = new FitStore("another");
  expect(other.cache.queue).toEqual([]);
  expect(other.list("user_profiles")).toEqual([]);
});
it("propone un único cambio sin aplicarlo", () => {
  const old = profile(s);
  expect(propose(["Baja", "Sí", "Me faltó", "Poco"])).toEqual({
    impact: "Sin saltos",
    reason: expect.any(String),
  });
  expect(propose(["Alta", "No", "Me faltó", "Poco"])).toEqual({
    minutes: 12,
    reason: expect.any(String),
  });
  expect(profile(s)).toEqual(old);
});
it("solo propone progresar con series, máquina y esfuerzo comparables", () => {
  const e = exercises.find((e) => e.id === "seated-cable-row")!;
  const rows = Array.from({ length: e.sets }, () =>
    s.save(
      "workout_sets",
      {
        exerciseId: e.id,
        reps: e.maxReps,
        completed: true,
        techniqueGood: true,
        loadBasis: "total",
        enteredWeightLb: 85,
        equipment: "A",
        rir: 2,
      },
      { session_id: "session", local_date: day },
    ),
  );
  expect(progression(e, rows, "total", "A", false)).toBe(85 + e.stepLb);
  expect(progression(e, rows, "total", "A", true)).toBeUndefined();
  expect(progression(e, rows, "total", "B", false)).toBeUndefined();
  expect(progression(e, rows, "per_hand", "A", false)).toBeUndefined();
  rows[0].data.rir = null;
  expect(progression(e, rows, "total", "A", false)).toBeUndefined();
  expect(comparable(rows)).toHaveLength(0);
  const prev: Row = {
    ...rows[0],
    local_date: shiftDate(day, -1),
    data: { ...rows[0].data, reps: e.minReps },
  };
  expect(comparable([...rows, prev])[0]).toMatchObject({
    first: e.minReps,
    last: e.maxReps,
  });
  prev.data.equipment = "B";
  expect(comparable([...rows, prev])).toHaveLength(0);
});
it("separa cero, ausencia, precedencia manual y estado de sincronización", () => {
  const iso = "2026-05-08T23:10:00Z",
    entry = {
      local_date: "2026-05-08",
      steps: 800,
      observed_at: iso,
      received_at: iso,
    };
  expect(stepsFor(undefined)).toBeUndefined();
  expect(stepsFor(0, entry)).toBe(0);
  expect(stepsFor(undefined, entry)).toBe(800);
  const paired = "2026-05-08T22:00:00Z";
  expect(stepStatus({ days: [] }, "")).toBe("Desconectado");
  expect(stepStatus({ days: [], paired }, "")).toMatch(/Pendiente/);
  expect(stepStatus({ days: [entry], paired }, "", Date.parse(iso))).toMatch(
    /confirmada/,
  );
  expect(stepStatus({ days: [entry], paired }, "", Date.parse(iso) + 9e7)).toBe(
    "Desactualizado",
  );
  expect(stepStatus({ days: [entry], paired }, "error")).toMatch(/Error/);
});
it("mantiene inventario, fuentes y revisión explícita para cada recurso local", () => {
  const ids = exercises.map((e) => e.id);
  expect(Object.keys(clips).sort()).toEqual(Object.keys(credits).sort());
  for (const [id, c] of Object.entries(credits)) {
    expect(ids).toContain(id);
    expect(c.source).toMatch(/^https:/);
    expect(c.license).toMatch(/^https:/);
    expect(c.bytes).toBeGreaterThan(0);
    expect(c.seconds).toBeGreaterThan(1);
    expect(c.cache).toBe(true);
  }
  expect(reviewInfo.tests).toContain("adapt.test.ts");
  for (const r of Object.values(rules)) {
    expect(r.source).toMatch(/^https:/);
    expect(r.limits.length).toBeGreaterThan(10);
  }
});

import {
  confirmWeek,
  parseWeek,
  restoreWeek,
  proposedDays,
} from "../src/lib/privateWeek";
const file = {
  version: 1,
  gear: ["chair", "wall"],
  minutes: 18,
  reviewDays: 42,
  summary: "Solo prueba local",
  sessions: [
    { focus: "Movilidad", ids: ["chair-squat", "wall-push-up"] },
    { focus: "Base", ids: ["glute-bridge", "chair-squat"], circuit: true },
  ],
};
it("la propuesta privada se revisa antes de confirmar y permite recuperar la semana", () => {
  patchProfile(s, { onboardingRequired: false });
  const before = s
      .list("workout_plans")
      .map((r) => r.data.title)
      .sort(),
    g = goals(s);
  const w = parseWeek(JSON.stringify(file));
  expect(proposedDays(w, [2, 5])[5].conditioning?.exerciseIds).toEqual(
    file.sessions[1].ids,
  );
  expect(
    s
      .list("workout_plans")
      .map((r) => r.data.title)
      .sort(),
  ).toEqual(before);
  confirmWeek(s, w, [2, 5]);
  expect(targetDays(s)).toEqual([2, 5]);
  expect(profile(s).weekBackup.plans).toHaveLength(7);
  expect(goals(s)).toEqual(g);
  expect(() => confirmWeek(s, w, [2, 5])).toThrow();
  restoreWeek(s);
  expect(
    s
      .list("workout_plans")
      .map((r) => r.data.title)
      .sort(),
  ).toEqual(before);
  expect(profile(s).weekBackup).toBeNull();
});
it("no permite equipo incompatible, días repetidos ni ignorar restricciones", () => {
  expect(() => parseWeek(JSON.stringify({ ...file, gear: [] }))).toThrow();
  const w = parseWeek(JSON.stringify(file));
  expect(() => proposedDays(w, [2, 2])).toThrow();
  patchProfile(s, {
    onboardingRequired: false,
    trainingPrefs: { avoid: ["glute-bridge"] },
  });
  expect(() => confirmWeek(s, w, [2, 5])).toThrow();
  expect(profile(s).weekBackup).toBeUndefined();
});
