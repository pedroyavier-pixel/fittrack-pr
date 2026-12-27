import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Trash2 } from "lucide-react";
import { isOngoing, removeWorkout, workoutChildren } from "../lib/session";
import { ZONE, dateLabel } from "../lib/time";
import type { FitStore, Row } from "../lib/store";

export function sessionLabel(row: Row, compact = false) {
  const at = Date.parse(row.data.startedAt || row.created_at || "");
  const clock = Number.isFinite(at)
    ? new Date(at).toLocaleTimeString("es-PR", {
        timeZone: ZONE,
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
  if (compact) {
    const status = isOngoing(row)
      ? "En curso"
      : row.data.strengthComplete === false
        ? "Parcial"
        : "Guardado";
    return [status, clock].filter(Boolean).join(" · ");
  }
  return [row.local_date && dateLabel(row.local_date), clock]
    .filter(Boolean)
    .join(" · ");
}

export function RemoveWorkout({
  store,
  row,
  onRemoved,
}: {
  store: FitStore;
  row: Row;
  onRemoved?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const title = row.data.title || row.data.plan?.title || "Entrenamiento";
  const action = isOngoing(row) ? "Descartar" : "Eliminar";
  const linked = open ? workoutChildren(store, row.id) : null;
  function confirm() {
    try {
      removeWorkout(store, row.id);
    } catch {
      setError(
        "No se pudo guardar el cambio. Revisa el espacio disponible y vuelve a intentarlo.",
      );
      return;
    }
    dialog.current?.close();
    onRemoved?.();
  }
  return (
    <>
      <button
        type="button"
        className="remove-workout"
        aria-label={action + " " + title + " · " + sessionLabel(row)}
        aria-haspopup="dialog"
        onClick={() => {
          setError("");
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Trash2 size={16} />
        {action}
      </button>
      {createPortal(
        <dialog
          className="confirm-workout"
          ref={dialog}
          aria-labelledby={id}
          aria-describedby={id + "-body"}
          onClose={() => setOpen(false)}
        >
          <h2 id={id}>¿{action} este entrenamiento?</h2>
          <div id={id + "-body"}>
            <p>
              <strong>{title}</strong>
              <br />
              {sessionLabel(row)}
            </p>
            <p>
              Se borrará esta sesión
              {!!linked?.sets.length &&
                " y " +
                  (linked.sets.length === 1
                    ? "su serie"
                    : "sus " + linked.sets.length + " series")}
              {!!linked?.cardio.length && ", incluido el cardio asociado"}. Tu
              plan y los demás entrenamientos se conservan.
            </p>
          </div>
          {error && <p role="alert">{error}</p>}
          <div>
            <button
              type="button"
              className="btn ghost"
              onClick={() => dialog.current?.close()}
            >
              Cancelar
            </button>
            <button type="button" className="btn" onClick={confirm}>
              {action}
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
