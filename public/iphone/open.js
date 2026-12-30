// Esta página solo devuelve un código PKCE. No inicializa el cliente web.
(() => {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  if (window.top !== window.self) return;
  const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  const state = query.get("ft_state");
  if (query.getAll("ft_state").length !== 1 || !uuid.test(state)) return;
  const code = query.get("code");
  const expired = query.has("error") || hash.has("error");
  if (!expired && (query.getAll("code").length !== 1 || !uuid.test(code))) return;
  // El destino y los campos son fijos. No se reenvían sesiones, fragmentos ni URLs.
  const app = new URL("com.pedroyavier.fittrackpr://auth/callback");
  app.searchParams.set("state", state);
  if (expired) app.searchParams.set("error", "expired");
  else app.searchParams.set("code", code);
  const button = document.querySelector("button");
  document.querySelector("h1").textContent = expired ? "El enlace ya no es válido" : "Abriendo FitTrack…";
  document.querySelector("p").textContent = expired
    ? "Vuelve a la app y solicita un enlace nuevo."
    : "Si tu iPhone pide confirmación, toca «Abrir». Si ya entraste, puedes cerrar esta página.";
  const open = () => location.replace(app.href);
  button.hidden = false;
  button.addEventListener("click", open);
  open();
})();
