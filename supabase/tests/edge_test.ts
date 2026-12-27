// Synthetic VAPID keys, mocked Auth, PostgREST and delivery. Run without network access.
import webpush from "npm:web-push@3.6.7";
import { digest } from "../functions/fittrack-steps/contract.ts";
function check(value: unknown, message: string) {
  if (!value) throw new Error(message);
}
Deno.test(
  "Pairing, import authorization, delivery, expiry and cancellation",
  async () => {
    const oldServe = Deno.serve,
      oldFetch = globalThis.fetch;
    const original = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].map(
      (k) => [k, Deno.env.get(k)] as const,
    );
    let handler: (r: Request) => Promise<Response>;
    const base = "https://app.example.invalid",
      endpoint = "https://web.push.apple.com/test";
    const keys = webpush.generateVAPIDKeys(),
      device = webpush.generateVAPIDKeys();
    const profile = {
      id: "test-user",
      email: "test@example.invalid",
      aud: "authenticated",
    };
    const sub = {
      id: "test-device",
      user_id: profile.id,
      endpoint,
      pr_date: "2031-06-06",
      slot: 17,
      push_keys: {
        p256dh: device.publicKey,
        auth: btoa("abcdefghijklmnop").replace(/=/g, ""),
      },
    };
    let stepHash = "",
      disabled = false,
      attempts = 0,
      code = 201,
      due: string | null = "first",
      limited = false;
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    try {
      Deno.env.set("SUPABASE_URL", base);
      Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "fake-local-key");
      Object.defineProperty(Deno, "serve", {
        value: (fn: typeof handler) => {
          handler = fn;
        },
        configurable: true,
      });
      globalThis.fetch = (async (
        input: RequestInfo | URL,
        options?: RequestInit,
      ) => {
        const req = new Request(input, options),
          u = new URL(req.url),
          path = u.pathname;
        if (req.url === endpoint) {
          attempts++;
          check(
            req.headers.get("content-encoding") === "aes128gcm" &&
              req.headers.has("authorization"),
            "missing encrypted payload or authorization",
          );
          check((await req.arrayBuffer()).byteLength > 90, "no body");
          return new Response(null, { status: code });
        }
        if (u.origin !== base) throw Error("unexpected network");
        if (path === "/auth/v1/user")
          return req.headers.get("authorization") === "Bearer test-session"
            ? json(profile)
            : json({ message: "unauthorized" }, 401);
        if (path.endsWith("/fittrack_step_devices") && req.method === "POST") {
          const body = await req.json();
          check(
            body.user_id === profile.id && !body.secret,
            "unexpected key storage",
          );
          stepHash = body.token_hash;
          return json({});
        }
        if (path.endsWith("/fittrack_import_steps"))
          return json(
            (await req.json()).p_hash === stepHash ? "saved" : "unauthorized",
          );
        if (path.endsWith("/fittrack_push_config"))
          return json({
            public_key: keys.publicKey,
            private_jwk: { d: keys.privateKey },
            cron_token: "test-cron",
          });
        if (path.endsWith("/fittrack_push_subscriptions")) {
          if (req.method === "PATCH") {
            disabled = (await req.json()).enabled === false;
            return json({});
          }
          if (u.searchParams.get("user_id") !== "eq." + profile.id)
            throw Error("missing device owner");
          return json(
            u.searchParams.get("select") === "endpoint,push_keys" ? [sub] : sub,
          );
        }
        if (path.endsWith("/fittrack_allow_test")) return json(!limited);
        if (path.endsWith("/fittrack_claim_push")) return json([sub]);
        if (path.endsWith("/fittrack_push_kind")) return json(due);
        if (path.endsWith("/fittrack_push_deliveries")) return json({});
        throw Error("unexpected request");
      }) as typeof fetch;
      const post = (body: unknown, headers: Record<string, string> = {}) =>
        handler(
          new Request(base, {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: JSON.stringify(body),
          }),
        );
      const auth = { authorization: "Bearer test-session" };
      await import("../functions/fittrack-steps/index.ts");
      check((await post({ action: "pair" })).status === 401, "missing session");
      check(
        (await post({ action: "pair" }, { authorization: "Bearer invalid" }))
          .status === 401,
        "invalid session",
      );
      const { secret } = await (await post({ action: "pair" }, auth)).json();
      check(
        secret?.length === 68 && stepHash === (await digest(secret)),
        "private pairing",
      );
      const now = new Date();
      const data = {
        date: new Date(now.valueOf() - 14400000).toISOString().slice(0, 10),
        steps: 0,
        observed_at: now.toISOString(),
        source: "ios_shortcuts",
      };
      check(
        (await post(data, { "x-fittrack-steps": secret })).status === 200,
        "import",
      );
      check(
        (
          await post(
            { ...data, user_id: "other" },
            { "x-fittrack-steps": secret },
          )
        ).status === 400,
        "overposting",
      );
      check(
        (await post({ action: "status" }, { "x-fittrack-steps": secret }))
          .status === 400,
        "scope",
      );
      await import("../functions/fittrack-push/index.ts");
      const body = { subscriptionId: sub.id, first: true };
      check((await post(body)).status === 401, "push unauthorized");
      check(
        (await post(body, { "x-fittrack-cron": "wrong" })).status === 401,
        "wrong scheduler credential",
      );
      const result = await post(body, auth);
      check(
        result.ok && (await result.json()).sent === 1,
        "encrypted test delivery",
      );
      limited = true;
      check((await post(body, auth)).status === 429, "test limit");
      const cron = { "x-fittrack-cron": "test-cron" };
      due = null;
      check(
        (await post({}, cron)).ok && attempts === 1,
        "recheck before delivery",
      );
      due = "first";
      code = 410;
      check(
        (await post({}, cron)).ok && attempts === 2 && disabled,
        "expired subscription",
      );
    } finally {
      Object.defineProperty(Deno, "serve", {
        value: oldServe,
        configurable: true,
      });
      globalThis.fetch = oldFetch;
      for (const [k, v] of original)
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
    }
  },
);
