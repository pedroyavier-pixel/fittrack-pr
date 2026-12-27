export function validSteps(value: unknown, now = Date.now()) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (
    Object.keys(v).sort().join() !== "date,observed_at,source,steps" ||
    v.source !== "ios_shortcuts" ||
    typeof v.steps !== "number" ||
    !Number.isSafeInteger(v.steps) ||
    v.steps < 0 ||
    v.steps > 200000
  )
    return false;
  if (
    typeof v.date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(v.date) ||
    typeof v.observed_at !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:-04:00|Z)$/.test(
      v.observed_at,
    )
  )
    return false;
  const at = Date.parse(v.observed_at);
  const day = (n: number) => new Date(n - 14400000).toISOString().slice(0, 10);
  const calendar = (d: string) =>
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d;
  return (
    calendar(v.date) &&
    calendar(v.observed_at.slice(0, 10)) &&
    Number.isFinite(at) &&
    Number(v.observed_at.slice(11,13)) < 24 &&
    at <= now + 120000 &&
    v.date <= day(now) &&
    v.date <= day(at) &&
    v.date >= day(now - 7 * 86400000)
  );
}
export async function readSmall(req: Request) {
  if (!req.body || Number(req.headers.get("content-length")) > 1024)
    throw Error();
  const reader = req.body.getReader(),
    bytes = new Uint8Array(1024);
  let position = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (position + value.length > 1024) {
      await reader.cancel();
      throw Error();
    }
    bytes.set(value, position);
    position += value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0, position)));
}
export async function digest(token: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
