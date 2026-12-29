// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ClockTimer } from "../src/components/ClockTimer";
import { LiveSession } from "../src/components/LiveSession";
import { Workout } from "../src/components/Workout";
import { FitStore, useStore } from "../src/lib/store";
import {
  launch,
  prepare,
  openSession,
  updateSession,
} from "../src/lib/session";
import {
  autoClockEnabled,
  requestClockForSet,
  setAutoClock,
} from "../src/lib/iphoneTimer";
import { prDate } from "../src/lib/time";

vi.mock("../src/lib/client", () => ({ supabase: {} }));
vi.mock("../src/components/ModelStage", () => ({ ModelStage: () => null }));

const assign = vi.fn();
const id = "iphone-test";
let store: FitStore;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("navigator", { userAgent: "iPhone", onLine: false });
  vi.stubGlobal("location", { assign });
  store = new FitStore(id);
});

afterEach(() => {
  cleanup();
  assign.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Session() {
  useStore(store);
  return (
    <LiveSession
      store={store}
      row={store.list("workout_sessions")[0]}
      now={Date.now()}
      unit="lb"
      back={() => {}}
      finish={() => {}}
    />
  );
}

function start(data = {}) {
  const row = launch(
    store,
    prDate(),
    prepare(
      store,
      {
        type: "strength",
        day: 1,
        title: "Prueba",
        walkMinutes: 0,
        exerciseIds: ["lat-pulldown"],
      },
      45,
    ),
  );
  updateSession(store, row.id, { restSeconds: 60, ...data });
  setAutoClock(id, true);
  render(<Session />);
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

it("solo se activa con permiso para esta cuenta en este iPhone", () => {
  const settings = render(<ClockTimer userId={id} />);
  const toggle = () =>
    screen.getByRole("switch", { name: "Iniciar al confirmar una serie" });
  requestClockForSet(id, Date.now() + 60000);
  expect(assign).not.toHaveBeenCalled();
  fireEvent.click(toggle());
  settings.unmount();
  render(<ClockTimer userId={id} />);
  expect((toggle() as HTMLInputElement).checked).toBe(true);
  expect(autoClockEnabled("otra")).toBe(false);
  expect(assign).not.toHaveBeenCalled();
  fireEvent.click(toggle());
  expect(autoClockEnabled(id)).toBe(false);
  setAutoClock(id, true);
  vi.stubGlobal("navigator", { userAgent: "Android" });
  requestClockForSet(id, Date.now() + 60000);
  expect(assign).not.toHaveBeenCalled();
});

it("al tocar ✓ envía únicamente los segundos tras guardar y nunca por edición, recarga ni deshacer", () => {
  start();
  let stored = 0;
  assign.mockImplementation(() => {
    stored = new FitStore(id)
      .list("workout_sets")
      .filter((r) => r.data.completed).length;
  });
  fill("Peso serie 1", "30");
  click("Confirmar serie 1");
  expect(stored).toBe(1);
  expect(assign).toHaveBeenCalledWith(
    "shortcuts://run-shortcut?name=FitTrack%20Descanso&input=text&text=60",
  );
  cleanup();
  store = new FitStore(id);
  render(<Session />);
  fill("Peso serie 1", "35");
  click("Actualizar serie 1");
  click("+15 s");
  click("Saltar");
  click("Deshacer serie 1");
  expect(assign).toHaveBeenCalledTimes(1);
  expect(store.list("workout_sets")).toHaveLength(0);
});

it("omite la llamada si falla la validación o el guardado local", () => {
  start();
  click("Confirmar serie 1");
  fill("Peso serie 1", "30");
  vi.spyOn(store, "persist").mockImplementationOnce(() => {
    throw Error("disco lleno");
  });
  click("Confirmar serie 1");
  expect(store.list("workout_sets")).toHaveLength(0);
  expect(assign).not.toHaveBeenCalled();
});

it("no llama a Atajos al elegir Sin pausa o al añadir una serie al historial", () => {
  start({ restSeconds: 0 });
  fill("Peso serie 1", "30");
  click("Confirmar serie 1");
  cleanup();
  updateSession(store, store.list("workout_sessions")[0].id, {
    restSeconds: 90,
    finishedAt: new Date().toISOString(),
  });
  render(<Session />);
  fill("Peso serie 2", "32");
  click("Confirmar serie 2");
  expect(store.list("workout_sets")).toHaveLength(2);
  expect(assign).not.toHaveBeenCalled();
});

it("si el sistema bloquea Atajos sigue disponible el descanso de FitTrack", () => {
  assign.mockImplementation(() => {
    throw Error("No se permite abrir Atajos");
  });
  start();
  fill("Peso serie 1", "30");
  click("Confirmar serie 1");
  expect(assign).toHaveBeenCalledTimes(1);
  expect(openSession(store)?.data.restUntil).toBeGreaterThan(Date.now());
  expect(store.list("workout_sets")).toHaveLength(1);
  expect(screen.getByRole("link", { name: /iniciar en Reloj/i })).toBeTruthy();
});

it("el registro detallado también abre el temporizador una sola vez por serie nueva", () => {
  setAutoClock(id, true);
  render(<Workout store={store} date="2026-11-09" unit="lb" />);
  click("Comenzar entrenamiento");
  fill("Segundos de descanso", "120");
  fill("Bench Press serie 1 peso lb", "25");
  fireEvent.change(
    screen.getAllByRole("spinbutton", { name: /Peso real de barra/ })[0],
    { target: { value: "35" } },
  );
  click("Completar serie 1 de Bench Press");
  expect(assign).toHaveBeenCalledWith(
    "shortcuts://run-shortcut?name=FitTrack%20Descanso&input=text&text=120",
  );
  fill("Bench Press serie 1 peso lb", "30");
  click("Completar serie 1 de Bench Press");
  expect(assign).toHaveBeenCalledTimes(1);
});
