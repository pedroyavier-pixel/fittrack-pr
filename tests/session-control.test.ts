// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type WorkoutDay } from "../src/data/training";
import { FitStore } from "../src/lib/store";
import { prDate } from "../src/lib/time";
import { timerLink } from "../src/components/ClockTimer";
import {
  canUsePlayer,
  elapsedSeconds,
  launch,
  openSession,
  prepare,
  reopenWorkout,
  restRemaining,
  updateSession,
  weekCount,
  workoutChildren,
} from "../src/lib/session";

vi.mock("../src/lib/client", () => ({ supabase: {} }));
let s: FitStore;
const date = prDate();
const day: WorkoutDay = {
  day: 1,
  type: "strength",
  title: "Prueba",
  walkMinutes: 0,
  exerciseIds: [
    "bench-press",
    "lat-pulldown",
    "dumbbell-row",
    "smith-squat",
    "lateral-raises",
    "hammer-curl",
  ],
};
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: false,
  });
  s = new FitStore("demo-sets");
});
describe("Volumen por tiempo", () => {
  it("adapta guías antiguas de dos series a 35 y 45 min sin reescribir el catálogo", () => {
    for (const id of day.exerciseIds!)
      s.save("exercise_catalog", { key: id, sets: 2, guideVersion: 3 });
    const medium = prepare(s, day, 35),
      long = prepare(s, day, 45);
    expect(medium.exercises.every((e) => e.sets === 3)).toBe(true);
    expect(long.exercises.every((e) => e.sets === 3)).toBe(true);
    expect(long.exercises.length).toBeGreaterThan(medium.exercises.length);
    expect(long.seconds).toBeGreaterThan(medium.seconds);
    expect(s.list("exercise_catalog").every((r) => r.data.sets === 2)).toBe(
      true,
    );
    expect(prepare(s, day, 30).exercises.every((e) => e.sets === 2)).toBe(true);
  });
  it("respeta ajustes explícitos y el modo de regreso", () => {
    s.save("exercise_catalog", {
      key: "bench-press",
      sets: 2,
      guideVersion: 3,
      manualSets: true,
    });
    s.save("exercise_catalog", { key: "lat-pulldown", sets: 4 });
    expect(prepare(s, day, 60).exercises.map((e) => e.sets)).toEqual([
      2, 4, 3, 3, 3, 3,
    ]);
    expect(prepare(s, day, 60, true).exercises.every((e) => e.sets <= 2)).toBe(
      true,
    );
  });
  it("incluye transiciones, lados y descansos sin exceder el límite", () => {
    for (let minutes = 6; minutes <= 90; minutes++) {
      const work = prepare(s, day, minutes);
      const sum = work.exercises.reduce(
        (seconds, e) =>
          seconds +
          45 +
          (e.unilateral ? 90 : 45) * e.sets +
          work.rest * (e.sets - 1),
        work.warmup,
      );
      expect(work.seconds).toBe(sum);
      expect(work.seconds).toBeLessThanOrEqual(minutes * 60);
      if (minutes > 30)
        expect(work.exercises.every((e) => e.sets >= 3)).toBe(true);
    }
  });
});
describe("Recuperación de entrenamientos", () => {
  it("recupera el descanso al recargar y congela la cuenta solo al pausar", () => {
    const row = launch(s, date, prepare(s, day, 40));
    const now = Date.now();
    updateSession(s, row.id, { restUntil: now + 90000, currentIndex: 1 });
    const restored = openSession(new FitStore(s.userId))!;
    expect(restRemaining(restored, now + 60000)).toBe(30);
    expect(restRemaining(restored, now + 93000)).toBe(0);
    expect(
      restRemaining(
        updateSession(s, row.id, { pausedAt: now + 43000 }),
        now + 600000,
      ),
    ).toBe(47);
  });
  it("edita sin alterar la duración ni el total semanal y reanuda una sola vez", () => {
    const row = launch(s, date, prepare(s, day, 45));
    const start = Date.parse(row.data.startedAt);
    const closed = new Date(start + 80000).toISOString();
    const set = s.save(
      "workout_sets",
      { completed: true, exerciseId: "lat-pulldown", setNumber: 1 },
      { session_id: row.id, local_date: date },
    );
    updateSession(s, row.id, {
      currentIndex: 1,
      restUntil: start + 180000,
      endedAt: closed,
      finishedAt: closed,
      elapsedSeconds: 60,
      strengthComplete: true,
    });
    s = new FitStore(s.userId);
    expect(() => updateSession(s, row.id, { restUntil: 1 }, "edit")).toThrow();
    const edited = updateSession(s, row.id, { notes: "corregido" }, "edit");
    expect(canUsePlayer(edited)).toBe(true);
    expect(elapsedSeconds(edited, start + 86400000)).toBe(60);
    expect(weekCount(s, date)).toBe(1);
    const later = start + 86400000;
    const reopened = reopenWorkout(s, row.id, later);
    expect(weekCount(s, date)).toBe(0);
    expect(reopened.local_date).toBe(date);
    expect(elapsedSeconds(reopened, later + 10000)).toBe(70);
    expect(restRemaining(reopened, later)).toBe(0);
    expect(reopened.data).toMatchObject({
      currentIndex: 1,
      notes: "corregido",
      endedAt: null,
      finishedAt: null,
    });
    expect(reopenWorkout(s, row.id, later + 1000).id).toBe(row.id);
    expect(workoutChildren(s, row.id).sets).toEqual([set]);
    expect(s.list("workout_sessions")).toHaveLength(1);
  });
  it("evita abrir dos sesiones y reactivar un registro externo", () => {
    const a = launch(s, date, prepare(s, day, 35));
    updateSession(s, a.id, { finishedAt: new Date().toISOString() });
    const b = launch(s, date, prepare(s, day, 35));
    expect(() => reopenWorkout(s, a.id)).toThrow(/en curso/);
    expect(openSession(s)?.id).toBe(b.id);
    expect(
      canUsePlayer({ ...b, data: { ...b.data, externalStrength: true } }),
    ).toBe(false);
  });
  it("el atajo recibe exclusivamente el número de segundos restantes", () => {
    expect(timerLink(23.1)).toBe(
      "shortcuts://run-shortcut?name=FitTrack%20Descanso&input=text&text=24",
    );
    for (const n of [0, NaN, -2, Infinity])
      expect(timerLink(n)).toBeUndefined();
  });
});
