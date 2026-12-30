// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AccountSettings } from "../src/components/AccountSettings";
import { FitStore } from "../src/lib/store";
import { profile } from "../src/lib/model";
import { patchProfile } from "../src/lib/session";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  updateUser: vi.fn(),
  reauthenticate: vi.fn(),
}));
vi.mock("../src/lib/client", () => ({ supabase: { auth } }));
let store: FitStore;
const online = (on: boolean) =>
  Object.defineProperty(navigator, "onLine", { configurable: true, value: on });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const secret = "test-synthetic-only";
function fillPassword(confirm = secret) {
  fill("Nueva contraseña", secret);
  fill("Confirmar nueva contraseña", confirm);
}
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  online(false);
  store = new FitStore("local-test");
  patchProfile(store, {
    name: "Alex",
    unit: "lb",
    startDate: "2026-04-01",
    initialWeightLb: 173.8,
    trainingPrefs: { minutes: 35 },
  });
  auth.getSession.mockResolvedValue({
    data: { session: { user: { id: store.userId } } },
    error: null,
  });
  auth.updateUser.mockResolvedValue({
    data: { user: { id: store.userId } },
    error: null,
  });
  auth.reauthenticate.mockResolvedValue({ error: null });
  online(true);
  render(<AccountSettings store={store} email="account@example.invalid" />);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});
it("edita los datos con guardado local sin sobrescribir la rutina ni los objetivos", () => {
  online(false);
  click("Editar perfil");
  fill("Nombre", "  Sara  ");
  fill("Unidad de peso", "kg");
  fill("Inicio del seguimiento", "2026-02-06");
  click("Guardar perfil");
  expect(screen.getByRole("status").textContent).toMatch(/sincronizará/);
  expect(profile(new FitStore(store.userId))).toMatchObject({
    name: "Sara",
    unit: "kg",
    initialWeightLb: 173.8,
    startDate: "2026-02-06",
    trainingPrefs: { minutes: 35 },
  });
  expect(store.list("user_goals")).toHaveLength(0);
  expect(screen.getByText("Sara")).toBeTruthy();
  expect(auth.updateUser).not.toHaveBeenCalled();
});
it("valida el nombre y permite cancelar sin modificar el perfil", () => {
  click("Editar perfil");
  fill("Nombre", " ");
  click("Guardar perfil");
  expect(screen.getByRole("alert").textContent).toMatch(/nombre/);
  click("Cancelar");
  expect(profile(store).name).toBe("Alex");
});
it("permite establecer una contraseña tras entrar por enlace y no la incluye en la caché", async () => {
  const before = localStorage.getItem(store.key);
  click("Cambiar contraseña");
  fillPassword();
  click("Mostrar nueva contraseña");
  expect(screen.getByLabelText("Nueva contraseña").getAttribute("type")).toBe(
    "text",
  );
  click("Ocultar nueva contraseña");
  click("Guardar contraseña");
  await screen.findByText("Contraseña actualizada.");
  expect(auth.updateUser).toHaveBeenCalledExactlyOnceWith({ password: secret });
  expect(localStorage.getItem(store.key)).toBe(before);
  expect(JSON.stringify(store.cache)).not.toContain(secret);
  click("Cambiar contraseña");
  expect(
    (screen.getByLabelText("Nueva contraseña") as HTMLInputElement).value,
  ).toBe("");
});
it("impide claves cortas, distintas o sin conexión y nunca deja un envío pendiente", async () => {
  click("Cambiar contraseña");
  fillPassword("otra");
  fill("Nueva contraseña", "corta");
  click("Guardar contraseña");
  expect(screen.getByRole("alert").textContent).toMatch(/12 caracteres/);
  fillPassword("otra");
  click("Guardar contraseña");
  expect(screen.getByRole("alert").textContent).toMatch(/no coinciden/);
  online(false);
  fillPassword();
  click("Guardar contraseña");
  await screen.findByText(/Necesitas conexión/);
  expect(auth.updateUser).not.toHaveBeenCalled();
  expect(auth.getSession).not.toHaveBeenCalled();
  expect(JSON.stringify(localStorage)).not.toContain(secret);
});
it("comprueba la sesión antes de cambiar la clave y descarta respuestas ajenas", async () => {
  auth.getSession.mockResolvedValue({
    data: { session: { user: { id: "other" } } },
  });
  click("Cambiar contraseña");
  fillPassword();
  click("Guardar contraseña");
  await screen.findByText(/Tu sesión cambió/);
  expect(auth.updateUser).not.toHaveBeenCalled();
});
it("pide verificación solo si el proveedor la requiere, sin enviar el código hasta que se pulse el botón", async () => {
  auth.updateUser.mockResolvedValueOnce({
    error: { code: "reauthentication_needed" },
  });
  click("Cambiar contraseña");
  fillPassword();
  click("Guardar contraseña");
  await screen.findByText("Enviar código");
  expect(auth.reauthenticate).not.toHaveBeenCalled();
  click("Enviar código");
  await screen.findByLabelText("Código de verificación");
  fill("Código de verificación", "123456");
  click("Guardar contraseña");
  await screen.findByText("Contraseña actualizada.");
  expect(auth.reauthenticate).toHaveBeenCalledTimes(1);
  expect(auth.updateUser).toHaveBeenLastCalledWith({
    password: secret,
    nonce: "123456",
  });
});
it("mantiene el formulario si se rechaza la contraseña y no presenta el error interno", async () => {
  auth.updateUser.mockResolvedValueOnce({
    error: { code: "same_password", message: "internal" },
  });
  click("Cambiar contraseña");
  fillPassword();
  click("Guardar contraseña");
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toMatch(/diferente/),
  );
  expect(document.body.innerText || document.body.textContent).not.toContain(
    "internal",
  );
  expect(screen.queryByText("Contraseña actualizada.")).toBeNull();
});
