import { createClient } from "@supabase/supabase-js";
export const projectUrl =
  import.meta.env.MODE === "demo"
    ? "http://127.0.0.1:1"
    : import.meta.env.VITE_SUPABASE_URL ||
      "https://rdomgmmqmkczdaxnmqos.supabase.co";
export const supabase = createClient(
  projectUrl,
  import.meta.env.MODE === "demo"
    ? "demo-only"
    : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        "sb_publishable_DdbP-vdUMTY-tlLgFp0k_w_uU4jecdb",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
