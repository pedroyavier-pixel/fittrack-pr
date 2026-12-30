import { useState, type FormEvent } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { supabase } from "../lib/client";
import type { EditorActions } from "./AccountSettings";

function Secret({
  label,
  name,
  disabled,
}: {
  label: string;
  name: string;
  disabled: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="account-secret">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          required
          disabled={disabled}
          autoComplete={
            name === "current" ? "current-password" : "new-password"
          }
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          type="button"
          aria-label={
            (visible ? "Ocultar" : "Mostrar") + " " + label.toLowerCase()
          }
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  );
}

const signInAgain =
  "Tu sesión cambió. Vuelve a entrar con el enlace por correo y abre Ajustes.";
const offline = "Necesitas conexión a internet para cambiar la contraseña.";
type Problem = { code?: string; status?: number; message?: string };
function problemText(e: Problem) {
  if (!navigator.onLine) return offline;
  if (e.status === 429 || e.code?.includes("rate_limit"))
    return "Espera unos minutos antes de volver a intentarlo.";
  if (e.status === 401 || e.code?.startsWith("session_")) return signInAgain;
  switch (e.code) {
    case "same_password":
      return "Elige una contraseña diferente de la anterior.";
    case "weak_password":
      return "Usa una contraseña más segura. Combina letras, números y símbolos.";
    case "reauthentication_not_valid":
    case "otp_expired":
      return "El código no es válido o caducó. Verifícalo o solicita otro.";
    default:
      return "No se pudo confirmar el cambio. Comprueba tu conexión y vuelve a intentarlo.";
  }
}

export function PasswordForm({
  userId,
  email,
  cancel,
  saved,
}: EditorActions & { userId: string; email?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [verify, setVerify] = useState<"needed" | "sent" | null>(null);
  const [current, setCurrent] = useState(false);
  const demo = import.meta.env.MODE === "demo";
  async function validSession() {
    if (!navigator.onLine) {
      setError(offline);
      return false;
    }
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== userId) {
      setError(signInAgain);
      return false;
    }
    return true;
  }
  async function sendCode() {
    if (busy || demo) return;
    setBusy("send");
    setError("");
    try {
      if (!(await validSession())) return;
      const { error } = await supabase.auth.reauthenticate();
      if (error) return setError(problemText(error));
      setVerify("sent");
    } catch {
      setError(
        "No se pudo enviar el código. Comprueba tu conexión e inténtalo de nuevo.",
      );
    } finally {
      setBusy(null);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || demo || verify === "needed") return;
    const form = event.currentTarget;
    // Estos valores nunca entran en FitStore, la cola sin conexión ni las exportaciones.
    const values = new FormData(form);
    const password = String(values.get("password") || "");
    const nonce = String(values.get("nonce") || "").trim();
    if (!password.trim() || [...password].length < 12)
      return setError("Usa al menos 12 caracteres.");
    if (password !== values.get("confirm"))
      return setError("Las contraseñas no coinciden.");
    if (verify === "sent" && !nonce)
      return setError("Escribe el código de verificación.");
    setBusy("save");
    setError("");
    try {
      if (!(await validSession())) return;
      const { data, error } = await supabase.auth.updateUser({
        password,
        ...(verify === "sent" ? { nonce } : {}),
        ...(current
          ? { current_password: String(values.get("current") || "") }
          : {}),
      });
      if (error) {
        if (
          error.code === "reauthentication_needed" ||
          error.code === "reauth_nonce_missing"
        ) {
          setVerify("needed");
          return;
        }
        if (
          error.code === "reauthentication_not_valid" ||
          error.code === "otp_expired"
        )
          setVerify("sent");
        if (
          error.code === "invalid_credentials" ||
          /current[_ ]password/i.test(error.message)
        ) {
          setCurrent(true);
          setError(
            current
              ? "Revisa la contraseña actual."
              : "Tu cuenta requiere la contraseña actual para confirmar este cambio.",
          );
          return;
        }
        setError(problemText(error));
        return;
      }
      if (data.user?.id !== userId) return setError(signInAgain);
      form.reset();
      saved("Contraseña actualizada.");
    } catch {
      setError(problemText({}));
    } finally {
      setBusy(null);
    }
  }

  return (
    <form
      className="account-editor"
      aria-label="Cambiar contraseña"
      onSubmit={submit}
      method="post"
    >
      <div className="account-heading">
        <h2>Cambiar contraseña</h2>
        <button
          type="button"
          aria-label="Cerrar cambio de contraseña"
          onClick={cancel}
          disabled={!!busy}
        >
          <X size={20} />
        </button>
      </div>
      {demo ? (
        <p className="muted">
          Entra con tu cuenta de FitTrack para cambiar la contraseña. La
          demostración no modifica cuentas.
        </p>
      ) : (
        <>
          {email && (
            <input
              type="text"
              hidden
              readOnly
              autoComplete="username"
              value={email}
            />
          )}
          <p className="muted">
            Usa al menos 12 caracteres. Puedes elegir una frase fácil de
            recordar.
          </p>
          {current && (
            <Secret
              name="current"
              label="Contraseña actual"
              disabled={!!busy}
            />
          )}
          <Secret name="password" label="Nueva contraseña" disabled={!!busy} />
          <Secret
            name="confirm"
            label="Confirmar nueva contraseña"
            disabled={!!busy}
          />
          {verify && (
            <div className="account-verify">
              <p role="status">
                {verify === "needed"
                  ? "Para confirmar tu identidad, solicita un código a tu correo."
                  : "Revisa el código que enviamos a tu correo."}
              </p>
              {verify === "sent" && (
                <label className="field">
                  Código de verificación
                  <input
                    name="nonce"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    required
                    disabled={!!busy}
                  />
                </label>
              )}
              <button
                type="button"
                className="btn ghost"
                disabled={!!busy}
                onClick={sendCode}
              >
                {busy === "send"
                  ? "Enviando…"
                  : verify === "needed"
                    ? "Enviar código"
                    : "Reenviar código"}
              </button>
            </div>
          )}
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <div className="account-buttons">
            <button
              className="btn ghost"
              type="button"
              disabled={!!busy}
              onClick={cancel}
            >
              Cancelar
            </button>
            <button
              className="btn primary"
              disabled={!!busy || verify === "needed"}
              type="submit"
            >
              {busy === "save" ? "Guardando…" : "Guardar contraseña"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
