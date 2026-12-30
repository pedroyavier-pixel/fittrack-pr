// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import {
  emailReturnURL,
  finishEmailSignIn,
  protectPKCE,
} from "../src/lib/iosAuth";
import { iosRequest, isNativeIOS } from "../src/lib/ios";

vi.mock("../src/lib/ios", () => ({
  isNativeIOS: vi.fn(),
  iosRequest: vi.fn(),
}));
const bridge = vi.mocked(iosRequest);
const code = "11111111-2222-4333-8444-555555555555";
const start = vi.fn();
const exchange = vi.fn();
const session = vi.fn();
const auth = { exchangeCodeForSession: exchange, getSession: session };
const begin = () => new URL(emailReturnURL()).searchParams.get("ft_state");
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.mocked(isNativeIOS).mockReturnValue(true);
  session.mockResolvedValue({ data: { session: null } });
  exchange.mockResolvedValue({ data: { session: {} }, error: null });
});
it("conserva la ruta web y no intenta canjear códigos en un navegador", async () => {
  vi.mocked(isNativeIOS).mockReturnValue(false);
  expect(emailReturnURL()).toBe(location.origin + import.meta.env.BASE_URL);
  expect(await finishEmailSignIn(auth, start)).toBe("none");
  expect(bridge).not.toHaveBeenCalled();
});
it("solo el último enlace pendiente en el iPhone puede canjearse y solo una vez", async () => {
  const first = begin(),
    state = begin();
  expect(first).not.toBe(state);
  bridge
    .mockResolvedValueOnce({ state: first, code })
    .mockResolvedValue({ state, code });
  expect(await finishEmailSignIn(auth, start)).toBe("wrong-device");
  const results = await Promise.all([
    finishEmailSignIn(auth, start),
    finishEmailSignIn(auth, start),
  ]);
  expect(results.sort()).toEqual(["success", "wrong-device"]);
  expect(exchange).toHaveBeenCalledExactlyOnceWith(code);
  expect(start).toHaveBeenCalledTimes(1);
  expect(localStorage.length).toBe(0);
});
it("no acepta sesiones en la URL ni cambia una cuenta ya abierta", async () => {
  bridge.mockResolvedValueOnce({
    state: begin(),
    access_token: "bad",
    refresh_token: "bad",
  });
  expect(await finishEmailSignIn(auth, start)).toBe("expired");
  session.mockResolvedValue({ data: { session: {} } });
  bridge.mockResolvedValueOnce({ state: begin(), code });
  expect(await finishEmailSignIn(auth, start)).toBe("none");
  expect(exchange).not.toHaveBeenCalled();
});
it("rechaza un enlace inválido, caducado o rechazado por el servidor", async () => {
  bridge.mockResolvedValueOnce({ state: begin(), error: "expired" });
  expect(await finishEmailSignIn(auth, start)).toBe("expired");
  bridge.mockResolvedValueOnce({ state: begin(), code });
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7200000);
  try {
    expect(await finishEmailSignIn(auth, start)).toBe("expired");
  } finally {
    now.mockRestore();
  }
  expect(exchange).not.toHaveBeenCalled();
  bridge.mockResolvedValueOnce({ state: begin(), code });
  exchange.mockResolvedValue({ data: { session: null }, error: {} });
  expect(await finishEmailSignIn(auth, start)).toBe("expired");
});
it("usa S256 incluso si WebKit no proporciona crypto.subtle y falla si no puede proteger el envío", async () => {
  const origin = "https://example.supabase.co";
  const init = {
    method: "POST",
    body: JSON.stringify({
      code_challenge_method: "plain",
      code_challenge: "a".repeat(90),
    }),
  };
  bridge.mockResolvedValueOnce("z".repeat(43));
  const result = await protectPKCE(
    origin,
    origin + "/auth/v1/otp?redirect_to=example",
    init,
  );
  expect(JSON.parse(String(result?.body))).toEqual({
    code_challenge_method: "s256",
    code_challenge: "z".repeat(43),
  });
  await expect(
    protectPKCE(origin, origin + "/auth/v1/signup", init),
  ).rejects.toThrow();
  const password = { method: "POST", body: "unchanged" };
  expect(
    await protectPKCE(
      origin,
      origin + "/auth/v1/token?grant_type=password",
      password,
    ),
  ).toBe(password);
});
