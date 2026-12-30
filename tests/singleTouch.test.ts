// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installSingleTouch } from "../src/lib/singleTouch";

let remove: () => void;
const canvas = document.createElement("canvas");
const control = document.createElement("button");
const locked = () => document.documentElement.classList.contains("multi-touch");

function emit(type: string, fields: object = {}, target: Element = canvas) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, fields);
  return target.dispatchEvent(event);
}
function touch(type: string, count: number, target?: Element) {
  return emit("touch" + type, { touches: Array(count) }, target);
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.append(canvas, control);
  remove = installSingleTouch(document);
});
afterEach(() => {
  remove();
  canvas.remove();
  control.remove();
  vi.useRealTimers();
});

it("preserva el desplazamiento con un dedo, el ratón y los controles normales", () => {
  expect(touch("start", 1)).toBe(true);
  expect(touch("move", 1)).toBe(true);
  expect(emit("pointermove", { pointerType: "touch", isPrimary: true })).toBe(
    true,
  );
  expect(touch("end", 0)).toBe(true);
  expect(emit("click", {}, control)).toBe(true);
  expect(emit("gesturestart")).toBe(true);
  expect(locked()).toBe(false);
});

it("frena una pinza o un arrastre aunque cada dedo toque un elemento distinto", () => {
  touch("start", 1);
  expect(
    emit("pointerdown", { pointerType: "touch", isPrimary: false }, control),
  ).toBe(false);
  expect(touch("start", 2, control)).toBe(false);
  expect(locked()).toBe(true);
  expect(emit("gesturestart")).toBe(false);
  expect(emit("gesturechange")).toBe(false);
  expect(touch("move", 2)).toBe(false);
  expect(emit("pointermove", { pointerType: "mouse" })).toBe(true);
  expect(touch("end", 1, control)).toBe(false);
  expect(emit("pointermove", { pointerType: "touch", isPrimary: true })).toBe(
    false,
  );
  expect(touch("move", 1)).toBe(false);
  expect(touch("end", 0)).toBe(false);
  vi.runAllTimers();
  expect(locked()).toBe(false);
  expect(touch("start", 1)).toBe(true);
});

it("responde al siguiente toque sin esperar a que termine la inercia", () => {
  touch("start", 2);
  touch("end", 0);
  expect(locked()).toBe(true);
  expect(touch("start", 1)).toBe(true);
  expect(locked()).toBe(false);
  touch("start", 2);
  vi.runAllTimers();
  expect(locked()).toBe(true);
  touch("cancel", 0);
  vi.runAllTimers();
  expect(locked()).toBe(false);
});

it("evita bloqueos al ir a segundo plano, cancelar o desmontar la aplicación", () => {
  touch("start", 2);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(locked()).toBe(false);
  expect(touch("move", 1)).toBe(true);
  touch("start", 2);
  remove();
  expect(locked()).toBe(false);
  expect(touch("start", 2)).toBe(true);
  expect(emit("gesturechange")).toBe(true);
});
