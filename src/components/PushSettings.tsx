import { isNativeIOS } from "../lib/ios";
import { IOSRest } from "./IOSRest";
import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, Check, Share } from "lucide-react";
import {
  currentPush,
  disablePush,
  enablePush,
  pushSupport,
  testPush,
} from "../lib/push";
import { profile } from "../lib/model";
import { targetDays, patchProfile } from "../lib/session";
import type { FitStore } from "../lib/store";

export function PushSettings({ store }: { store: FitStore }) {
  const userId = store.userId,
    p = profile(store),
    preview = import.meta.env.MODE === "demo";
  const { supported, needsInstall, ios } = pushSupport();
  const permission = supported ? Notification.permission : "default";
  const native = isNativeIOS();
  const canRegister = !native && !preview && supported && !needsInstall;
  const localKey = "ft-push:" + userId;
  const pendingKey = localKey + ":test";
  const [subscription, setSub] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [sent, setSent] = useState(() => localStorage.getItem(pendingKey)),
    [confirmed, setConfirmed] = useState(() => localStorage.getItem(localKey));
  const request = useRef(0);
  const [draft, setDraft] = useState<{
    days: number[];
    first: number;
    second: number;
    paused?: boolean;
    weekly?: boolean;
    walk?: boolean;
  }>();
  const days = targetDays(store);
  const options: NonNullable<typeof draft> = draft ?? {
    first: 17,
    second: 20,
    ...p.reminders,
    days: (Array.isArray(p.reminders?.days)
      ? p.reminders.days
      : days) as number[],
  };
  const [saved, setSaved] = useState("");
  function setOptions(next: typeof draft) {
    setSaved("");
    setDraft(next);
  }
  useEffect(() => {
    if (!canRegister || busy) return;
    const refresh = async () => {
      if (document.hidden) return;
      const id = ++request.current;
      try {
        const sub = await currentPush(userId);
        if (id !== request.current) return;
        setSub(sub);
        setFailed(false);
      } catch {
        if (id === request.current) setFailed(true);
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request.current++;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, canRegister, busy]);
  async function run(fn: () => Promise<void>) {
    request.current++;
    setBusy(true);
    setMessage("");
    try {
      await fn();
      setFailed(false);
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : "No se pudo verificar el dispositivo. Revisa la conexión.",
      );
    } finally {
      setBusy(false);
    }
  }
  const registered = permission === "granted" && subscription;
  const status = preview
    ? "Simulación local"
    : needsInstall
      ? "Añade FitTrack a tu inicio"
      : !supported
        ? "Avisos no disponibles"
        : permission === "denied"
          ? "Permiso bloqueado"
          : failed
            ? "No se pudo comprobar el registro"
            : !registered
              ? "Activa los avisos"
              : p.reminders?.paused
                ? "Avisos en pausa"
                : confirmed === subscription
                  ? "Prueba confirmada"
                  : "Avisos activados";
  const Icon =
    registered && !p.reminders?.paused
      ? BellRing
      : permission === "denied"
        ? BellOff
        : Bell;
  const activate = () =>
    run(async () => {
      const id = await enablePush(userId);
      setSub(id);
    });
  const schedule = (key: "first" | "second") => (
    <label className="field">
      {key === "first" ? "Primer aviso" : "Segundo aviso"}
      <select
        value={options[key]}
        onChange={(ev) =>
          setOptions({ ...options, [key]: Number(ev.target.value) })
        }
      >
        {Array.from({ length: 24 }, (_, h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, "0")}:00
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="push-card reminders">
      {native ? <><IOSRest notifications/><IOSRest/></> : <>
      <h2 role="status">
        <Icon size={22} />
        {status}
      </h2>
      {preview ? (
        <p>Esta vista no solicita permisos ni envía avisos.</p>
      ) : needsInstall ? (
        <ol className="install-steps">
          <li>
            En Safari, toca <Share size={16} aria-hidden="true" />{" "}
            <strong>Compartir</strong> y elige{" "}
            <strong>Agregar a Inicio</strong>.
          </li>
          <li>
            Si aparece <strong>Abrir como app web</strong>, déjalo activado.
            Toca <strong>Agregar</strong>.
          </li>
          <li>
            Abre el icono FT, toca la campana y elige{" "}
            <strong>Activar notificaciones</strong>.
          </li>
        </ol>
      ) : !supported ? (
        <p>
          {ios
            ? "Necesitas iOS o iPadOS 16.4 o posterior. Actualiza el dispositivo y abre FitTrack desde la pantalla de inicio."
            : "Abre FitTrack en un navegador compatible con notificaciones web."}
        </p>
      ) : permission === "denied" ? (
        <p>
          {ios
            ? "En Ajustes del dispositivo, abre Notificaciones → FitTrack y activa Permitir notificaciones. Después vuelve aquí."
            : "Permite las notificaciones de FitTrack en la configuración del navegador y vuelve aquí."}
        </p>
      ) : !registered ? (
        <>
          <p>
            Recibe un recordatorio si aún tienes pendiente tu entrenamiento.
          </p>
          <button className="cta" disabled={busy} onClick={activate}>
            {busy ? "Un momento…" : "Activar notificaciones"}
          </button>
        </>
      ) : (
        <>
          <p>
            {p.reminders?.paused
              ? "Quita la pausa en tu horario para volver a recibir recordatorios."
              : "Solo te recordaremos entrenar si tu sesión sigue pendiente."}
          </p>
          <button
            className="cta"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await testPush(registered);
                localStorage.setItem(pendingKey, registered);
                setSent(registered);
                setMessage(
                  "Prueba enviada. Comprueba si llegó la notificación.",
                );
              })
            }
          >
            Enviar prueba
          </button>
          {sent === registered && (
            <button
              className="btn ghost"
              onClick={() => {
                localStorage.setItem(localKey, registered);
                localStorage.removeItem(pendingKey);
                setConfirmed(registered);
                setSent(null);
                setMessage("Recepción confirmada en este dispositivo.");
              }}
            >
              <Check size={16} /> Me llegó
            </button>
          )}
        </>
      )}
      </>}
      {message && <p role="status">{message}</p>}
      {!native && store.cache.queue.length > 0 && (
        <p>Hay cambios sin sincronizar. Los avisos aún pueden llegar.</p>
      )}
      <details open={native || !!registered}>
        <summary>Días y horas</summary>
        <p>
          Hora de Puerto Rico. Elige tus días de fuerza. El segundo aviso solo
          llega si la sesión sigue pendiente.
        </p>
        <div className="choices">
          {[1, 2, 3, 4, 5, 6, 0].map((day, i) => (
            <button
              key={day}
              disabled={!days.includes(day)}
              aria-pressed={days.includes(day) && options.days.includes(day)}
              onClick={() =>
                setOptions({
                  ...options,
                  days: options.days.includes(day)
                    ? options.days.filter((d) => d !== day)
                    : [...options.days, day],
                })
              }
            >
              {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"][i]}
            </button>
          ))}
        </div>
        <div className="grid2">
          {schedule("first")}
          {schedule("second")}
        </div>
        {(["paused", "weekly", "walk"] as const).filter(k=>!native||k!=="walk").map((k, i) => (
          <label key={k} className="check-row">
            <input
              type="checkbox"
              checked={!!options[k]}
              onChange={(ev) =>
                setOptions({ ...options, [k]: ev.target.checked })
              }
            />
            {
              [
                "Pausar avisos",
                "Revisión semanal · domingo a las 12:00",
                "Paseo opcional · 15:00, con pasos recientes",
              ][i]
            }
          </label>
        ))}
        {!options.days.some((day) => days.includes(day)) && !options.paused && (
          <p>Sin días seleccionados, no recibirás avisos de fuerza.</p>
        )}
        {options.first >= options.second ? (
          <p>El segundo aviso debe ser posterior al primero.</p>
        ) : (
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() =>
              run(async () => {
                patchProfile(store, {
                  reminders: {
                    ...options,
                    days: options.days.filter((day) => days.includes(day)),
                  },
                });
                setOptions(undefined);
                setSaved("Horario guardado. Se aplicará al sincronizar.");
              })
            }
          >
            Guardar horario
          </button>
        )}
        {saved && <p role="status">{saved}</p>}
      </details>
      {!native && <details>
        <summary>Si no llegó el aviso</summary>
        <p>
          Revisa Notificaciones y Concentración en Ajustes. Abre la app
          instalada y vuelve a comprobar el registro. Espera un minuto entre
          pruebas.
        </p>
      </details>}
      {registered && (
        <button
          disabled={busy}
          className="turn-off"
          onClick={() =>
            run(async () => {
              await disablePush(userId);
              localStorage.removeItem(localKey);
              localStorage.removeItem(pendingKey);
              setConfirmed(null);
              setSub(null);
              setSent(null);
              setMessage("Notificaciones desactivadas en este dispositivo.");
            })
          }
        >
          Desactivar en este dispositivo
        </button>
      )}
    </section>
  );
}
