import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
const root = createRoot(document.getElementById("root")!);
if (import.meta.env.MODE === "demo")
  import("./demo").then(({ preview }) => root.render(preview()));
else root.render(<App />);
if ("serviceWorker" in navigator)
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js", {
        scope: import.meta.env.BASE_URL,
      })
      .catch(() => {});
  });
import "./v2.css";
