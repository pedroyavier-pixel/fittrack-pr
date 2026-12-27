import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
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

export function PushSettings({
  store,
  compact = false,
}: {
  store: FitStore;
  compact?: boolean;
}) {
  const userId = store.userId,
    p = profile(store),
    preview = import.meta.env.MODE === "demo";
  const { supported, needsInstall } = pushSupport();
  const permission = supported ? Notification.permission : "default";
  const [subscription, setSub] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [sent, setSent] = useState(false);
  const localKey = "ft-push:" + userId;
  const [confirmed, setConfirmed] = useState(() =>
    localStorage.getItem(localKey),
  );
  const dismissed = localKey + ":later:" + (p.personalization?.savedAt || "v2");
  const [later, setLater] = useState(
    () => localStorage.getItem(dismissed) === "1",
  );
  const [show, setShow] = useState(!compact);
  const [options, setOptions] = useState<{
    days: number[];
    first: number;
    second: number;
    paused?: boolean;
    weekly?: boolean;
    walk?: boolean;
  }>(() => ({
    first: 17,
    second: 20,
    days: targetDays(store),
    ...p.reminders,
  }));
  useEffect(() => {
    if (preview || !supported || needsInstall) return;
    let live = true;
    const refresh = () =>
      currentPush(userId)
        .then((v) => {
          if (live) {
            setSub(v);
            setFailed(false);
          }
        })
        .catch(() => {
          if (live) setFailed(true);
        });
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, [userId]);
  async function run(fn: () => Promise<void>) {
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
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const status = preview
    ? "Simulación local"
    : needsInstall
      ? "Instalación pendiente"
      : !supported
        ? "Sin soporte en este navegador"
        : permission === "denied"
          ? "Permiso denegado"
          : failed
            ? "Error de conexión"
            : permission !== "granted"
              ? "Permiso pendiente"
              : !subscription
                ? "Permiso concedido · dispositivo sin registrar"
                : confirmed === subscription
                  ? "Prueba recibida y confirmada"
                  : "Dispositivo registrado en el servidor";
  const activate = () => {
    setShow(true);
    if (!preview && supported && !needsInstall && permission !== "denied")
      void run(async () => {
        const id = await enablePush(userId);
        setSub(id);
        setSent(false);
      });
  };
  const activateLabel = permission === "granted" ? "Reparar" : "Activar";
  if (compact && !show && (later || subscription || preview))
    return (
      <button className="muted-action" onClick={() => setShow(true)}>
        <Bell size={17} /> Recordatorios · {status}
      </button>
    );
  if (compact && !show)
    return (
      <section className="push-card">
        <h3>¿Quieres que te avise si no has entrenado?</h3>
        <button onClick={activate}>{activateLabel}</button>
        <button
          onClick={() => {
            localStorage.setItem(dismissed, "1");
            setLater(true);
          }}
        >
          Más tarde
        </button>
      </section>
    );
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
    <section className="push-card">
      <h3>Recordatorios</h3>
      <p role="status">{status}</p>
      {preview ? (
        <p>Esta vista no solicita permisos ni envía avisos.</p>
      ) : needsInstall ? (
        <p>
          En Safari, toca Compartir → Añadir a pantalla de inicio. Abre FitTrack
          desde el icono y toca Activar.
        </p>
      ) : permission === "denied" ? (
        <p>
          Activa FitTrack en Ajustes → Notificaciones. Puedes seguir usando la
          app sin avisos.
        </p>
      ) : (
        supported && (
          <div>
            {!subscription ? (
              <button disabled={busy} onClick={activate}>
                {activateLabel}
              </button>
            ) : (
              <>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await testPush(subscription);
                      setSent(true);
                      setMessage(
                        "El servicio aceptó la prueba. Comprueba la pantalla y confirma la recepción.",
                      );
                    })
                  }
                >
                  Enviar prueba
                </button>
                {sent && (
                  <button
                    onClick={() => {
                      localStorage.setItem(localKey, subscription);
                      setConfirmed(subscription);
                      setSent(false);
                      setMessage("Recepción confirmada en este dispositivo.");
                    }}
                  >
                    Me llegó
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await disablePush(userId);
                      localStorage.removeItem(localKey);
                      setConfirmed(null);
                      setSub(null);
                      setSent(false);
                    })
                  }
                >
                  Desactivar este dispositivo
                </button>
              </>
            )}
          </div>
        )
      )}
      {store.cache.queue.length > 0 && (
        <p>Hay registros sin sincronizar. Los avisos aún pueden llegar.</p>
      )}
      {message && <p role="status">{message}</p>}
      <details>
        <summary>Días y horas de Puerto Rico</summary>
        <p>
          Los avisos siguen los días de fuerza y sus cambios de fecha. El
          segundo solo llega si sigue pendiente.
        </p>
        <div className="choices">
          {[1, 2, 3, 4, 5, 6, 0].map((day, i) => (
            <button
              key={day}
              disabled={!targetDays(store).includes(day)}
              aria-pressed={options.days.includes(day)}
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
        {(["paused", "weekly", "walk"] as const).map((k, i) => (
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
        {options.first >= options.second ? (
          <p>El segundo aviso debe ser posterior al primero.</p>
        ) : (
          <button
            onClick={() =>
              run(async () => {
                patchProfile(store, { reminders: options });
                setMessage("Horario guardado. Se aplicará al sincronizar.");
              })
            }
          >
            Guardar horario
          </button>
        )}
      </details>
      <details>
        <summary>Si no llegó el aviso</summary>
        <p>
          Revisa Notificaciones y Concentración en Ajustes. Abre la app
          instalada y vuelve a comprobar el registro. Espera un minuto entre
          pruebas.
        </p>
      </details>
      {compact && (
        <button
          onClick={() => {
            setShow(false);
            setLater(true);
          }}
        >
          Cerrar
        </button>
      )}
    </section>
  );
}
