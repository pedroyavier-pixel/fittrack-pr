import type { Plugin } from "vite";
import { defaultProject } from "../src/lib/project";

export function browserPolicy(project: string, key?: string) {
  const url = new URL(project);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    !(url.protocol === "https:" || (local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Usa el origen HTTPS del proyecto Supabase.");
  // Evita que un error al copiar variables incluya una clave de servidor en dist.
  if (
    key &&
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) &&
    !(local && key === "demo-only")
  ) {
    let anon = false;
    try {
      const payload = JSON.parse(
        Buffer.from(key.split(".")[1], "base64url").toString(),
      );
      anon = key.split(".").length === 3 && payload.role === "anon";
    } catch {
      /* clave desconocida */
    }
    if (!anon)
      throw new Error(
        "FitTrack solo admite una clave pública de Supabase en el cliente.",
      );
  }
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "script-src 'self'",
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    "manifest-src 'self'",
    "worker-src 'self'",
    "connect-src 'self' blob: " +
      url.origin +
      " " +
      url.origin.replace(/^http/, "ws"),
  ].join("; ");
}

export function secureBuild(): Plugin {
  let policy: string;
  return {
    name: "fittrack-browser-policy",
    apply: "build",
    configResolved(config) {
      const env = config.env;
      policy =
        config.mode === "demo"
          ? browserPolicy(defaultProject).replace(
              /connect-src .+$/,
              "connect-src 'self' blob:",
            )
          : browserPolicy(
              env.VITE_SUPABASE_URL || defaultProject,
              env.VITE_SUPABASE_PUBLISHABLE_KEY,
            );
    },
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
      );
    },
  };
}
