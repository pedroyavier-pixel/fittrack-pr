import { createClient } from "npm:@supabase/supabase-js@2.100.1";
import { digest, readSmall, validSteps } from "./contract.ts";
const headers = {
  "Access-Control-Allow-Origin": "https://pedroyavier-pixel.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization,apikey,content-type,x-client-info",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const reply = (status: number, body: Record<string, unknown> = { ok: false }) =>
  new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (
    req.method !== "POST" ||
    req.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  )
    return reply(400);
  let body;
  try {
    body = await readSmall(req);
  } catch {
    return reply(400);
  }
  try {
    const db = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const key = req.headers.get("x-fittrack-steps");
    if (key !== null) {
      if (!/^fts_[0-9a-f]{64}$/.test(key)) return reply(401);
      if (!validSteps(body)) return reply(400);
      const { data, error } = await db.rpc("fittrack_import_steps", {
        p_hash: await digest(key),
        p_date: body.date,
        p_steps: body.steps,
        p_at: body.observed_at,
      });
      if (error) return reply(503);
      if (data === "unauthorized") return reply(401);
      if (data === "limited") return reply(429);
      if (data !== "saved" && data !== "unchanged") return reply(400);
      return reply(200, { ok: true, status: data });
    }
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user) return reply(401);
    const devices = "fittrack_step_devices";
    if (body?.action === "pair") {
      const secret =
        "fts_" +
        Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
      const { error } = await db
        .from(devices)
        .upsert(
          {
            user_id: user.id,
            token_hash: await digest(secret),
            paired_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      return error ? reply(503) : reply(200, { ok: true, secret });
    }
    if (body?.action === "revoke") {
      const { error } = await db.from(devices).delete().eq("user_id", user.id);
      return error ? reply(503) : reply(200, { ok: true });
    }
    if (body?.action !== "status") return reply(400);
    const [device, days] = await Promise.all([
      db.from(devices).select("paired_at").eq("user_id", user.id).maybeSingle(),
      db
        .from("fittrack_step_days")
        .select("local_date,steps,observed_at,received_at")
        .eq("user_id", user.id)
        .order("received_at", { ascending: false })
        .limit(30),
    ]);
    return device.error || days.error
      ? reply(503)
      : reply(200, {
          ok: true,
          paired: device.data?.paired_at || null,
          days: days.data,
        });
  } catch {
    return reply(503);
  }
});
