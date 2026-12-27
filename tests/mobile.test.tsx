// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FitStore } from "../src/lib/store";
import { openSession, removeWorkout, weekCount } from "../src/lib/session";
import { prDate, shiftDate } from "../src/lib/time";
import { PushSettings } from "../src/components/PushSettings";
import { RemoveWorkout } from "../src/components/RemoveWorkout";

vi.mock("../src/lib/client", () => ({ supabase: {} }));
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: false,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Eliminar solo el entrenamiento elegido", () => {
  function sample(done = true) {
    const store = new FitStore("own");
    const date = prDate();
    const session = {
      title: "Pierna",
      startedAt: new Date().toISOString(),
      plan: { type: "strength" },
      finishedAt: done ? new Date().toISOString() : null,
    };
    store.save("workout_plans", session.plan);
    const first = store.save("workout_sessions", session, { local_date: date });
    const second = store.save(
      "workout_sessions",
      { ...session, finishedAt: new Date().toISOString() },
      { local_date: date },
    );
    const options = { local_date: date, session_id: first.id };
    store.save("workout_sets", { completed: true }, options);
    store.save(
      "workout_sets",
      { sessionId: first.id },
      { local_date: shiftDate(date, 1) },
    );
    store.save("cardio_logs", { conditioning: true }, options);
    const cardio = store.save(
      "cardio_logs",
      { minutes: 20 },
      { local_date: date },
    );
    const set = store.save(
      "workout_sets",
      { completed: true },
      { local_date: date, session_id: second.id },
    );
    return { store, first, second, cardio, set, date };
  }
  it("incluye el cardio vinculado, las series de otra fecha y las referencias anteriores", () => {
    const { store, first, second, cardio, set, date } = sample();
    expect(weekCount(store, date)).toBe(2);
    const persist = vi.spyOn(store, "persist");
    removeWorkout(store, first.id);
    expect(persist).toHaveBeenCalledOnce();
    const offline = new FitStore(store.userId);
    expect(offline.list("workout_sessions")).toEqual([second]);
    expect(offline.list("workout_sets")).toEqual([set]);
    expect(offline.list("cardio_logs")).toEqual([cardio]);
    expect(offline.list("workout_plans")).toHaveLength(1);
    expect(offline.cache.queue.filter((q) => q.row.deleted_at)).toHaveLength(4);
    expect(weekCount(offline, date)).toBe(1);
    expect(() => removeWorkout(offline, first.id)).toThrow();
  });
  it("revierte la lista y la cola si se agota el espacio local", () => {
    const { store, first } = sample(false);
    const before = JSON.stringify(store.cache);
    vi.spyOn(store, "persist").mockImplementation(() => {
      throw Error("QuotaExceededError");
    });
    expect(() => removeWorkout(store, first.id)).toThrow();
    expect(JSON.stringify(store.cache)).toEqual(before);
    expect(openSession(store)?.id).toBe(first.id);
  });
  it("conserva las series de una sesión antigua abierta hasta poder descartarla sin red", () => {
    const s = new FitStore("old");
    const local_date = shiftDate(prDate(), -36);
    const session = s.save(
      "workout_sessions",
      { startedAt: local_date + "T23:59:00Z" },
      { local_date },
    );
    s.save(
      "workout_sets",
      { completed: true },
      { local_date, session_id: session.id },
    );
    s.cache.queue = [];
    s.persist();
    const restored = new FitStore(s.userId);
    expect(restored.list("workout_sets")).toHaveLength(1);
    removeWorkout(restored, session.id);
    expect(openSession(restored)).toBeUndefined();
    expect(restored.cache.queue).toHaveLength(2);
  });
  it("cancelar conserva la sesión y confirmar descarta solo después de mostrar el resumen", () => {
    const { store, first } = sample(false);
    const done = vi.fn();
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: {
        configurable: true,
        value() {
          this.open = true;
        },
      },
      close: {
        configurable: true,
        value() {
          this.open = false;
          this.dispatchEvent(new Event("close"));
        },
      },
    });
    render(<RemoveWorkout store={store} row={first} onRemoved={done} />);
    const open = () =>
      fireEvent.click(screen.getByRole("button", { name: /Descartar Pierna/ }));
    open();
    expect(screen.getByRole("dialog").textContent).toMatch(/2 series.*cardio/);
    fireEvent.click(screen.getByText("Cancelar"));
    expect(openSession(store)?.id).toBe(first.id);
    expect(done).not.toHaveBeenCalled();
    open();
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(done).toHaveBeenCalledOnce();
    expect(openSession(store)).toBeUndefined();
  });
});

describe("Avisos en iPhone", () => {
  function phone(installed: boolean, permission = "default") {
    const requestPermission = vi.fn().mockResolvedValue("denied");
    vi.stubGlobal("navigator", {
      userAgent: "iPhone",
      standalone: installed,
      serviceWorker: { getRegistration: async () => null },
    });
    vi.stubGlobal("Notification", { permission, requestPermission });
    vi.stubGlobal("PushManager", class {});
    render(<PushSettings store={new FitStore("phone")} />);
    return requestPermission;
  }
  it("en Safari muestra los pasos para instalar sin pedir permiso", () => {
    const request = phone(false);
    expect(screen.getByText("Agregar a Inicio")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Activar notificaciones" }),
    ).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it("pide permiso directamente al tocar el botón de la app instalada", async () => {
    const request = phone(true);
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Activar notificaciones" }),
    );
    expect(request).toHaveBeenCalledOnce();
    expect(await screen.findByText(/No se concedió/)).toBeTruthy();
  });
  it("si el permiso ya está bloqueado explica cómo corregirlo", () => {
    const request = phone(true, "denied");
    expect(screen.getByText(/Permitir notificaciones/)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});
