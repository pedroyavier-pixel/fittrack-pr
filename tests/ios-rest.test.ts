// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { FitStore } from "../src/lib/store";
import { openSession, updateSession, removeWorkout } from "../src/lib/session";
import { listenToIOS, localReminders } from "../src/lib/iosWorkout";
import { iosRequest, type IOSRequest } from "../src/lib/ios";
import { requestClockForSet, setAutoClock } from "../src/lib/iphoneTimer";

vi.mock("../src/lib/client", () => ({ supabase: {} }));
const phone = vi.hoisted(() => ({ enabled: true }));
vi.mock("../src/lib/ios", async (real) => ({
  ...(await real<typeof import("../src/lib/ios")>()),
  isNativeIOS: () => phone.enabled,
  iosRequest: vi.fn(async (req: IOSRequest) =>
    req.op === "rest" ? { until: req.until } : true,
  ),
}));
const deliver = vi.mocked(iosRequest);
let store: FitStore, id: string, detach: (() => void) | undefined;
const until = () => Date.now() + 60000;
const dispatched = () =>
  deliver.mock.calls
    .map(([msg]) => msg)
    .filter((m) => ["stop", "rest"].includes(m.op));
beforeEach(() => {
  vi.stubGlobal("navigator", { userAgent: "iPhone", onLine: false });
  vi.stubGlobal("location", { assign: vi.fn() });
  phone.enabled = true;
  localStorage.clear();
  deliver.mockClear();
  store = new FitStore("test-ios");
  store.hydrated = true;
  id = store.save("workout_sessions", {
    startedAt: new Date().toISOString(),
    title: "Entrenamiento privado",
  }).id;
});
afterEach(() => {
  detach?.();
  detach = undefined;
  vi.unstubAllGlobals();
});
it("en iOS el temporizador usa el puente sin lanzar Atajos ni enviar datos del perfil", () => {
  setAutoClock(store.userId, true);
  detach = listenToIOS(store, vi.fn());
  const time = until();
  updateSession(store, id, { restUntil: time });
  requestClockForSet(store.userId, time);
  updateSession(store, id, { currentIndex: 2, notes: "privado" });
  updateSession(store, id, { restUntil: time + 15000 });
  updateSession(store, id, { pausedAt: Date.now() });
  updateSession(store, id, { pausedAt: null, restUntil: time + 16000 });
  removeWorkout(store, id);
  expect(location.assign).not.toHaveBeenCalled();
  expect(dispatched()).toEqual([
    { op: "stop" },
    { op: "rest", id, until: time },
    { op: "rest", id, until: time + 15000 },
    { op: "stop" },
    { op: "rest", id, until: time + 16000 },
    { op: "stop" },
  ]);
});
it("integra +15 s y Saltar desde la pantalla bloqueada sin iniciar otra sesión", async () => {
  const time = until();
  updateSession(store, id, { restUntil: time });
  deliver.mockResolvedValueOnce({ until: time + 15000 });
  detach = listenToIOS(store, vi.fn());
  await Promise.resolve();
  expect(openSession(store)?.data.restUntil).toBe(time + 15000);
  deliver.mockResolvedValueOnce({ until: 0 });
  window.dispatchEvent(new Event("fittrack-ios-sync"));
  await Promise.resolve();
  expect(openSession(store)?.data.restUntil).toBe(0);
  expect(store.list("workout_sessions")).toHaveLength(1);
  expect(dispatched().at(-1)).toEqual({ op: "stop" });
});
it("las respuestas tardías del reloj anterior no modifican otra serie", async () => {
  const first = until();
  updateSession(store, id, { restUntil: first });
  deliver.mockResolvedValueOnce({ until: 0 });
  detach = listenToIOS(store, vi.fn());
  updateSession(store, id, { restUntil: first + 30000 });
  await Promise.resolve();
  expect(openSession(store)?.data.restUntil).toBe(first + 30000);
  updateSession(store, id, { finishedAt: new Date().toISOString() });
  expect(dispatched().at(-1)).toEqual({ op: "stop" });
});
it("la app web no activa el puente", () => {
  phone.enabled = false;
  detach = listenToIOS(store, vi.fn());
  updateSession(store, id, { restUntil: until() });
  expect(deliver).not.toHaveBeenCalled();
});
it("evita recordatorios de fuerza con sesión abierta y respeta los días y horas de Puerto Rico", () => {
  const now = Date.parse("2026-11-09T09:00:00-04:00");
  store.save("user_profiles", {
    reminders: { days: [1], first: 17, second: 20 },
  });
  const schedule = () => localReminders(store, now);
  expect(schedule().every((item) => item.at > now + 86400000)).toBe(true);
  removeWorkout(store, id);
  expect(schedule()[0]).toEqual({
    at: Date.parse("2026-11-09T17:00:00-04:00"),
    kind: "first",
  });
});
