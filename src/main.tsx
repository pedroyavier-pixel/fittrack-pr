import { isNativeIOS, prepareIOS } from "./lib/ios";
import { installSingleTouch } from "./lib/singleTouch";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
// GitHub Pages no admite configurar frame-ancestors mediante cabeceras propias.
if (import.meta.env.PROD && window.top !== window.self) {
  document.body.textContent = "Abre FitTrack directamente en tu navegador.";
  throw new Error("FitTrack requiere una ventana independiente.");
}
prepareIOS();
const removeTouchGuard = installSingleTouch(document);
if (import.meta.hot) import.meta.hot.dispose(removeTouchGuard);
const root = createRoot(document.getElementById("root")!);
if (import.meta.env.MODE === "demo")
  import("./demo").then(({ preview }) => root.render(preview()));
else root.render(<App />);
if (!isNativeIOS() && "serviceWorker" in navigator)
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js", {
        scope: import.meta.env.BASE_URL,
      })
      .catch(() => {});
  });
import "./v2.css";
