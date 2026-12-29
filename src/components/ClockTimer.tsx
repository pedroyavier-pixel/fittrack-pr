import { Timer } from "lucide-react";
import { formatTime } from "../lib/time";

const shortcutName = "FitTrack Descanso";
export function timerLink(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  return (
    "shortcuts://run-shortcut?name=" +
    encodeURIComponent(shortcutName) +
    "&input=text&text=" +
    Math.ceil(seconds)
  );
}

export function ClockTimer({
  seconds,
  until,
}: {
  seconds?: number;
  until?: number;
}) {
  if (!/iPhone|iPod/.test(navigator.userAgent)) return null;
  return (
    <details className="clock-setup">
      <summary>
        <Timer size={17} />{" "}
        {seconds ? "Usar el reloj del iPhone" : "Descanso en la Dynamic Island"}
      </summary>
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
          Iniciar en Reloj · {formatTime(seconds)}
        </a>
      ) : null}
      <p>
        Por primera vez, descarga el atajo, ábrelo en Archivos y añádelo con el
        nombre <b>{shortcutName}</b>.
      </p>
      <a
        href={import.meta.env.BASE_URL + "FitTrack-Descanso.shortcut"}
        download="FitTrack Descanso.shortcut"
      >
        Descargar atajo de Apple
      </a>
      <p>
        Durante el descanso, toca «Iniciar en Reloj». Solo se envían los
        segundos restantes. El temporizador del iPhone sigue al cerrar FitTrack.
        Si cambias o saltas el descanso, ajústalo también en Reloj.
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
