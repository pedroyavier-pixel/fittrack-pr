import { isNativeIOS } from "../lib/ios";
import { emailReturnURL, finishEmailSignIn } from "../lib/iosAuth";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { supabase } from "../lib/client";
export default function Auth() {
  const [mode, setMode] = useState<"login" | "signup" | "code">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const native = isNativeIOS();
  useEffect(() => {
    if (!native) return;
    let active = true;
    async function receive() {
      let exchanging = false;
      try {
        const result = await finishEmailSignIn(supabase.auth, () => {
          exchanging = true;
          setBusy(true);
          setMsg("Abriendo tu cuenta…");
        });
        if (!active || result === "none" || result === "success") return;
        setMode("code");
        setSent(false);
        setCode("");
        setMsg(
          result === "wrong-device"
            ? "Usa el último enlace que pediste desde este iPhone o solicita otro."
            : "El enlace caducó o ya se usó. Solicita uno nuevo.",
        );
      } catch {
        if (active)
          setMsg(
            "No se pudo abrir el enlace. Comprueba tu conexión y solicita uno nuevo.",
          );
      } finally {
        if (exchanging && active) setBusy(false);
      }
    }
    window.addEventListener("fittrack-ios-sync", receive);
    void receive();
    return () => {
      active = false;
      window.removeEventListener("fittrack-ios-sync", receive);
    };
  }, [native]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      if (mode === "code") {
        const verifying = sent && !!code.trim();
        const { error } = verifying
          ? await supabase.auth.verifyOtp({
              email,
              token: code.trim(),
              type: "email",
            })
          : await supabase.auth.signInWithOtp({
              email,
              options: {
                emailRedirectTo: emailReturnURL(),
                ...(native ? { shouldCreateUser: false } : {}),
              },
            });
        if (error) throw error;
        if (!verifying) {
          setSent(true);
          setMsg(
            native
              ? "Abre el último enlace del correo en este iPhone. Toca «Abrir» si iOS lo pide."
              : "Revisa tu correo. Puedes abrir el enlace recibido o introducir el código si aparece en el mensaje.",
          );
        }
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: emailReturnURL(),
          },
        });
        if (error) throw error;
        if (!data.session)
          setMsg(
            native
              ? "Abre el enlace de confirmación en este iPhone para entrar en FitTrack."
              : "Revisa tu correo y confirma tu cuenta. Después podrás entrar con tu contraseña.",
          );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
    } catch (e) {
      const status = (e as { status?: number })?.status;
      setMsg(
        status === 429
          ? "Espera unos minutos antes de volver a intentarlo."
          : !navigator.onLine
            ? "Revisa tu conexión a internet."
            : mode === "login"
              ? "Acceso denegado. Revisa el correo y la contraseña o entra con un enlace."
              : mode === "signup"
                ? "No se pudo crear la cuenta. Revisa el correo y la contraseña o usa el enlace de acceso."
                : "No se pudo confirmar el acceso. Solicita un enlace nuevo e inténtalo otra vez.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <header className="auth-minimal-brand">
        <h1>FITTRACK</h1>
        <p>Tu entrenamiento y progreso</p>
      </header>
      <div className="auth-minimal-layout">
        <section className="auth-card card" aria-label="Acceso a FitTrack">
          <div className="segmented">
            <button
              className={mode === "login" ? "active" : ""}
              onClick={() => {
                setPassword("");
                setMode("login");
                setMsg("");
              }}
            >
              Entrar
            </button>
            <button
              className={mode === "signup" ? "active" : ""}
              onClick={() => {
                setPassword("");
                setMode("signup");
                setMsg("");
              }}
            >
              Crear cuenta
            </button>
          </div>
          <form method="post" onSubmit={submit} className="stack">
            <label className="field">
              Correo electrónico
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (sent) {
                    setCode("");
                    setSent(false);
                    setMsg("");
                  }
                }}
                placeholder="tu@email.com"
              />
            </label>
            {mode !== "code" ? (
              <label className="field">
                Contraseña
                <input
                  type="password"
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  minLength={mode === "signup" ? 12 : undefined}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "signup" ? "Mínimo 12 caracteres" : "Tu contraseña"
                  }
                />
              </label>
            ) : (
              sent && (
                <label className="field">
                  {native
                    ? "Código si aparece en el correo (opcional)"
                    : "Código del correo"}
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required={!native}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Código de verificación"
                  />
                </label>
              )
            )}
            <button disabled={busy} className="btn primary" type="submit">
              {busy
                ? "Conectando…"
                : mode === "signup"
                  ? "Crear mi cuenta"
                  : mode === "code"
                    ? sent
                      ? native && !code.trim()
                        ? "Reenviar enlace"
                        : "Verificar código"
                      : "Recibir enlace de acceso"
                    : "Entrar a mi plan"}
              <ArrowRight size={18} />
            </button>
          </form>
          <button
            className="btn ghost"
            onClick={() => {
              setPassword("");
              setCode("");
              setMode(mode === "code" ? "login" : "code");
              setSent(false);
              setMsg("");
            }}
          >
            <Mail size={16} />
            {mode === "code"
              ? "Usar contraseña"
              : "Entrar con un enlace por correo"}
          </button>
          {msg && (
            <p className="notice" role="status">
              {msg}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
