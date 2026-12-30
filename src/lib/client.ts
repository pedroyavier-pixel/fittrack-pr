import { createClient } from "@supabase/supabase-js";
import { isNativeIOS } from "./ios";
import { protectPKCE } from "./iosAuth";
import { defaultProject } from "./project";
export const projectUrl =
  import.meta.env.MODE === "demo"
    ? "http://127.0.0.1:1"
    : import.meta.env.VITE_SUPABASE_URL || defaultProject;
export const supabase = createClient(
  projectUrl,
  import.meta.env.MODE === "demo"
    ? "demo-only"
    : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        "sb_publishable_DdbP-vdUMTY-tlLgFp0k_w_uU4jecdb",
  {
    global: {
      // La caché para uso sin conexión se gestiona por cuenta en FitStore.
      fetch: async (request, init) =>
        fetch(request, {
          ...(await protectPKCE(projectUrl, request, init)),
          cache: "no-store",
          credentials: "omit",
          referrerPolicy: "no-referrer",
        }),
    },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      flowType: isNativeIOS() ? "pkce" : "implicit",
      detectSessionInUrl: !isNativeIOS(),
    },
  },
);
