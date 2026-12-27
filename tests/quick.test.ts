// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from "vitest";
import { FitStore } from "../src/lib/store";
import { prDate, weekday } from "../src/lib/time";
import {
  prepare,
  launch,
  openSession,
  updateSession,
  progression,
} from "../src/lib/session";
import { clip } from "../src/components/Movement";
import type { WorkoutDay } from "../src/data/training";
vi.mock("../src/lib/client", () => ({ supabase: {} }));
const date = prDate();
const day: WorkoutDay = {
  day: weekday(date),
  type: "strength",
  title: "Prueba",
  exerciseIds: ["incline-dumbbell-press", "seated-cable-row", "smith-squat"],
  walkMinutes: 0,
};
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: false,
  });
});
it("conserva tres medios distintos al recargar una sesión y no abre una segunda", () => {
  const s = new FitStore("qa"),
    work = prepare(s, day, 25),
    row = launch(s, date, work);
  expect(new Set(work.exercises.map((e) => clip(e.id)))).toHaveLength(3);
  expect(work.exercises.every((e) => !!clip(e.id))).toBe(true);
  updateSession(s, row.id, { restUntil: 1500, currentIndex: 2 });
  expect(openSession(new FitStore("qa"))?.data).toMatchObject({
    restUntil: 1500,
    currentIndex: 2,
  });
  expect(launch(s, date, work).id).toBe(row.id);
  expect(openSession(new FitStore("other"))).toBeUndefined();
});
it("reduce volumen y conserva el límite de tiempo", () => {
  const s = new FitStore("qa");
  const short = prepare(s, day, 12),
    full = prepare(s, day, 30);
  expect(short.seconds).toBeLessThanOrEqual(12 * 60);
  expect(short.seconds).toBeLessThan(full.seconds);
  expect(
    progression(full.exercises[0], [], "per_hand", "", false),
  ).toBeUndefined();
});
