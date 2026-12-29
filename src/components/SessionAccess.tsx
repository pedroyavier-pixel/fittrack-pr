import { ChevronRight, Pencil, Play, Timer } from "lucide-react";
import {
  canUsePlayer,
  isOngoing,
  openSession,
  restRemaining,
} from "../lib/session";
import { dateLabel, formatTime } from "../lib/time";
import type { FitStore, Row } from "../lib/store";
import { label } from "../lib/exerciseLabel";

// Derivar siempre de las filas de la cuenta actual, también al volver sin conexión.
export function SessionAccess({
  store,
  now,
  date,
  open,
}: {
  store: FitStore;
  now: number;
  date: string;
  open: (row: Row) => void;
}) {
  const active = openSession(store);
  const row =
    active ||
    store
      .list("workout_sessions")
      .filter(
        (r) =>
          canUsePlayer(r) &&
          (r.local_date === date ||
            Date.parse(r.data.finishedAt || r.data.endedAt) >= now - 86400000),
      )
      .sort(
        (a, b) =>
          Date.parse(b.data.finishedAt || b.data.endedAt) -
          Date.parse(a.data.finishedAt || a.data.endedAt),
      )[0];
  if (!row || !canUsePlayer(row)) return null;
  const ongoing = isOngoing(row);
  const seconds = restRemaining(row, now);
  const paused =
    !!row.data.pausedAt || row.data.conditioningState?.status === "paused";
  const exercise = row.data.exercises[row.data.currentIndex || 0];
  const sub = ongoing
    ? !row.data.plan?.conditioning && exercise
      ? label(exercise)
      : row.data.title
    : [row.data.title, row.local_date && dateLabel(row.local_date)]
        .filter(Boolean)
        .join(" · ");
  const title = !ongoing
    ? "Editar entrenamiento"
    : paused
      ? "Sesión en pausa"
      : seconds
        ? "Descanso"
        : row.data.restUntil
          ? "Descanso terminado"
          : "Entrenamiento en curso";
  return (
    <button
      className={"session-access" + (ongoing ? " ongoing" : "")}
      onClick={() => open(row)}
    >
      {!ongoing ? (
        <Pencil size={17} />
      ) : seconds ? (
        <Timer size={19} />
      ) : (
        <Play size={17} />
      )}
      <span>
        <strong>
          {title}
          {seconds > 0 && (
            <>
              {" "}
              · <b role="timer">{formatTime(seconds)}</b>
            </>
          )}
        </strong>
        <small>{sub}</small>
      </span>
      {ongoing && <b>Volver</b>}
      <ChevronRight size={19} />
    </button>
  );
}
