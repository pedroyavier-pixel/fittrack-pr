import { isNativeIOS } from "../lib/ios";
import { IOSRest } from "./IOSRest";
import { Timer } from "lucide-react";
import { useState } from "react";
import {
  autoClockEnabled,
  isIPhone,
  setAutoClock,
  shortcutName,
  timerLink,
} from "../lib/iphoneTimer";
import { formatTime } from "../lib/time";

export function ClockTimer({
  userId,
  seconds,
  until,
}: {
  userId: string;
  seconds?: number;
  until?: number;
}) {
  const [automatic, setAutomatic] = useState(() => autoClockEnabled(userId));
  const [error, setError] = useState(false);
  if (isNativeIOS()) return seconds ? null : <IOSRest />;
  if (!isIPhone()) return null;
  return (
    <details className="clock-setup">
      <summary>
        <Timer size={17} />
        {seconds ? "Usar el reloj del iPhone" : "Descanso en la Dynamic Island"}
        {automatic && <span className="clock-on">Auto</span>}
      </summary>
      <label className="clock-auto">
        <input
          role="switch"
          type="checkbox"
          checked={automatic}
          onChange={(event) => {
            const enabled = event.target.checked;
            try {
              setAutoClock(userId, enabled);
              setAutomatic(enabled);
              setError(false);
            } catch {
              setError(true);
            }
          }}
        />
        Iniciar al confirmar una serie
      </label>
      {error && (
        <p role="alert">No se pudo guardar la opción en este iPhone.</p>
      )}
      <p>
        {automatic
          ? "Desde la próxima serie, al tocar ✓ FitTrack pedirá a Atajos que inicie el temporizador. iOS puede pedir confirmación."
          : "Instala el atajo una vez y activa esta opción para iniciar el descanso en Reloj al tocar ✓."}
      </p>
      {seconds && until ? (
        <a
          className="btn primary"
          href={timerLink(seconds)}
          onClick={(e) => {
            const current = timerLink((until - Date.now()) / 1000);
            if (current) e.currentTarget.href = current;
            else e.preventDefault();
          }}
        >
          {automatic ? "Si no empezó, iniciar en Reloj" : "Iniciar en Reloj"} ·{" "}
          {formatTime(seconds)}
        </a>
      ) : null}
      <a
        href={import.meta.env.BASE_URL + "FitTrack-Descanso.shortcut"}
        download="FitTrack Descanso.shortcut"
      >
        Descargar atajo de Apple
      </a>
      <p>
        Abre la descarga en Archivos y añade el atajo con el nombre{" "}
        <b>{shortcutName}</b>. Solo recibe los segundos restantes.
      </p>
      <p>
        Reloj sigue contando al cerrar FitTrack. Si cambias o saltas el
        descanso, ajústalo también en Reloj.
      </p>
      <details>
        <summary>Crear el atajo a mano</summary>
        <p>
          En Atajos crea «{shortcutName}» con la acción «Iniciar temporizador».
          Mantén pulsada la duración, elige «Entrada del atajo» y selecciona
          segundos.
        </p>
      </details>
    </details>
  );
}
