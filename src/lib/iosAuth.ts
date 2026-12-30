import { iosRequest, isNativeIOS } from "./ios";

const key = "ft-ios-sign-in";
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function emailReturnURL() {
  if (!isNativeIOS()) return location.origin + import.meta.env.BASE_URL;
  const state = crypto.randomUUID();
  // La clave PKCE se guarda por separado en el almacenamiento del SDK.
  localStorage.setItem(key, JSON.stringify({ state, at: Date.now() }));
  return (
    "https://pedroyavier-pixel.github.io/fittrack-pr/iphone/?ft_state=" + state
  );
}

export function forgetEmailRequest() {
  if (isNativeIOS()) localStorage.removeItem(key);
}

// Los orígenes locales de WebKit sin crypto.subtle hacen que auth-js elija
// "plain". Convierte el desafío mediante CryptoKit antes de cualquier envío.
export async function protectPKCE(
  project: string,
  request: RequestInfo | URL,
  init?: RequestInit,
): Promise<RequestInit | undefined> {
  if (!isNativeIOS() || init?.method !== "POST") return init;
  const url = new URL(request instanceof Request ? request.url : request);
  if (
    url.origin !== new URL(project).origin ||
    !["/auth/v1/otp", "/auth/v1/signup"].includes(url.pathname)
  )
    return init;
  if (typeof init.body !== "string")
    throw Error("Falta la solicitud de acceso.");
  const body = JSON.parse(init.body);
  if (body.code_challenge_method === "plain") {
    body.code_challenge = await iosRequest<string>({
      op: "challenge",
      verifier: body.code_challenge,
    });
    body.code_challenge_method = "s256";
  }
  if (
    body.code_challenge_method !== "s256" ||
    typeof body.code_challenge !== "string" ||
    !/^[\w-]{43}$/.test(body.code_challenge)
  )
    throw Error("No se pudo proteger el enlace de acceso.");
  return { ...init, body: JSON.stringify(body) };
}

type Callback = { state?: string; code?: string; error?: string };
type Auth = Pick<
  import("@supabase/supabase-js").SupabaseClient["auth"],
  "getSession" | "exchangeCodeForSession"
>;

export async function finishEmailSignIn(
  auth: Auth,
  onStart: () => void,
): Promise<"none" | "expired" | "wrong-device" | "success"> {
  if (!isNativeIOS()) return "none";
  const link = await iosRequest<Callback>({ op: "takeSignIn" });
  if (!link?.state) return "none";
  const pending = JSON.parse(localStorage.getItem(key) || "null");
  if (!pending || !uuid.test(link.state) || link.state !== pending.state)
    return "wrong-device";
  // Elimina el estado de forma síncrona antes del primer await para ignorar duplicados.
  forgetEmailRequest();
  const age = Date.now() - pending.at;
  if (
    !Number.isFinite(age) ||
    age < 0 ||
    age > 65 * 60000 ||
    link.error ||
    !link.code ||
    !uuid.test(link.code)
  )
    return "expired";
  if ((await auth.getSession()).data.session) return "none";
  onStart();
  const { data, error } = await auth.exchangeCodeForSession(link.code);
  if (error || !data.session) return "expired";
  return "success";
}
