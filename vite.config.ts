import { secureBuild } from "./scripts/browser-policy";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [secureBuild(), react(), tailwindcss()],
  // Keep local QA, exports and private previews out of the development server.
  server: {
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.qa/**"] },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ["recharts"],
          "three-core": [
            fileURLToPath(
              new URL(
                "./node_modules/three/build/three.core.js",
                import.meta.url,
              ),
            ),
          ],
          supabase: ["@supabase/supabase-js"],
        },
      },
    },
  },
  base: process.env.VITE_BASE_PATH || "/fittrack-pr/",
});
