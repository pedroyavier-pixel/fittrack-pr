import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { iosRequest, type IOSStatus } from "../lib/ios";

export function IOSRest({
  notifications = false,
}: {
  notifications?: boolean;
}) {
  const [status, set] = useState<IOSStatus>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const check = () =>
      void iosRequest<IOSStatus>({ op: "status" })
        .then((s) => {
          set(s);
          fail("");
        })
        .catch(() => fail("No se pudo consultar el estado de iOS."));
    check();
    window.addEventListener("fittrack-ios-sync", check);
    return () => window.removeEventListener("fittrack-ios-sync", check);
  }, []);
  const choice = notifications ? "reminders" : "restAlerts";
  async function toggle() {
    if (!status || busy) return;
    wait(true);
    try {
      const next = await iosRequest<IOSStatus>({
        op: "notifications",
        scope: notifications ? "workout" : "rest",
        enabled: !status[choice],
      });
      set(next);
      fail("");
      window.dispatchEvent(new Event("fittrack-ios-sync"));
    } catch {
      fail("No se pudo cambiar el aviso del iPhone.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="push-card">
      <h2>
        <Timer size={20} />
        {notifications
          ? "Recordatorios en este iPhone"
          : "Descanso en la Dynamic Island"}
      </h2>
      {!notifications && (
        <p>
          {status?.island === false
            ? "Activa las actividades en vivo de FitTrack en Ajustes del iPhone para ver el contador."
            : "Al confirmar una serie con descanso, verás la cuenta en la pantalla bloqueada y en la Dynamic Island de los modelos compatibles. Mantén pulsada la isla para añadir 15 s o saltar."}
        </p>
      )}
      {notifications && (
        <p>
          Recibe avisos locales de fuerza y revisión semanal. Al abrir la app se
          actualizan las próximas dos semanas según tu horario y tus registros
          de este iPhone.
        </p>
      )}
      {status?.blocked && (
        <p>Permite las notificaciones de FitTrack en Ajustes del iPhone.</p>
      )}
      {status && !status.blocked && (
        <label className="clock-auto">
          <input
            type="checkbox"
            role="switch"
            checked={status[choice]}
            disabled={busy}
            onChange={toggle}
          />
          {notifications
            ? "Recibir recordatorios"
            : "Avisar al terminar el descanso"}
        </label>
      )}
      {status && (status.blocked || !status.island) && (
        <button
          className="btn ghost"
          onClick={() =>
            void iosRequest({ op: "settings" }).catch(() =>
              fail("Abre Ajustes del iPhone y elige FitTrack."),
            )
          }
        >
          Abrir ajustes del iPhone
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
