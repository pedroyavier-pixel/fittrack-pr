// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const script = readFileSync("public/iphone/open.js", "utf8");
const page = readFileSync("public/iphone/index.html", "utf8");
const state = "12121212-1234-4678-9876-123456789000";
const code = "34343434-1234-4678-9876-123456789000";
function visit(search, hash = "", frame = false) {
  document.body.innerHTML = new DOMParser().parseFromString(page, "text/html").body.innerHTML;
  const location = { pathname: "/fittrack-pr/iphone/", search, hash, replace: vi.fn() };
  const history = { replaceState: vi.fn() };
  const run = new Function("location","history","window","document",script);
  run(location, history, frame ? { top: {}, self: {} } : window, document);
  expect(history.replaceState).toHaveBeenCalledWith(null, "", location.pathname);
  return location.replace;
}

it("devuelve solo el código y su estado al iPhone sin abrir una sesión web", () => {
  const redirect = visit(`?code=${code}&ft_state=${state}&next=https://example.org/`, "#access_token=ignored");
  expect(redirect).toHaveBeenCalledWith(`com.pedroyavier.fittrackpr://auth/callback?state=${state}&code=${code}`);
  expect(document.body.innerHTML).not.toContain(code);
  expect(document.querySelector("button").hidden).toBe(false);
  document.querySelector("button").click();
  expect(redirect).toHaveBeenCalledTimes(2);
});
it("los errores no reenvían mensajes, enlaces ni credenciales", () => {
  const redirect = visit(`?ft_state=${state}`, "#error=access_denied&error_description=detail");
  expect(redirect).toHaveBeenCalledWith(`com.pedroyavier.fittrackpr://auth/callback?state=${state}&error=expired`);
  expect(document.body.textContent).not.toContain("detail");
});
it("ignora marcos, parámetros repetidos, credenciales y entradas arbitrarias", () => {
  const valid = `?ft_state=${state}&code=${code}`;
  for (const query of [`?code=${code}`, `?ft_state=${state}&code=javascript:0`, valid + "&code=2", valid + "&ft_state=3", "?access_token=abc"]) {
    expect(visit(query)).not.toHaveBeenCalled();
    expect(document.querySelector("button").hidden).toBe(true);
  }
  expect(visit(valid, "", true)).not.toHaveBeenCalled();
});
