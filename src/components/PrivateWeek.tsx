import { useState } from "react";
import { profile, exerciseLibrary } from "../lib/model";
import { spacedDays, mondayOrder } from "../lib/trainingDesign";
import { gearNames, targetDays } from "../lib/session";
import { FitStore } from "../lib/store";
import {
  confirmWeek,
  parseWeek,
  restoreWeek,
  type Proposal,
} from "../lib/privateWeek";
import { label } from "./Movement";
export function PrivateWeek({
  store,
  done,
}: {
  store: FitStore;
  done: () => void;
}) {
  const [week, setWeek] = useState<Proposal>(),
    [days, setDays] = useState<number[]>([]),
    [msg, message] = useState(""),
    [accepted, accept] = useState(false);
  const p = profile(store),
    lib = exerciseLibrary(store);
  if (import.meta.env.MODE === "demo") return null;
  const order = [1, 2, 3, 4, 5, 6, 0],
    names = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  function act(fn: () => void) {
    try {
      fn();
      setWeek(undefined);
      accept(false);
      done();
      message("Semana actualizada. Tus registros se conservan.");
    } catch (e) {
      message(e instanceof Error ? e.message : "No se pudo guardar la semana.");
    }
  }
  return (
    <details className="review-card">
      <summary>Semana privada</summary>
      <div className="stack">
        {p.weekBackup ? (
          <>
            <p>{p.trainingPrefs?.summary}</p>
            <p>Revisión prevista · {p.trainingPrefs?.reviewOn}</p>
            <button
              onClick={() => {
                if (
                  confirm(
                    "¿Restaurar el calendario, horario y preferencias previos a la importación? Se reemplazarán los ajustes posteriores de la semana.",
                  )
                )
                  act(() => restoreWeek(store));
              }}
            >
              Restaurar semana anterior
            </button>
          </>
        ) : p.guideBlocked || p.trainingPrefs?.alarm ? (
          <p>La guía está en pausa. Revisa primero tus restricciones.</p>
        ) : (
          <>
            <p>
              El archivo se revisa en el dispositivo. Solo al confirmar se
              guardan la semana y sus preferencias en tu cuenta.
            </p>
            <label className="field">
              Abrir propuesta de FitTrack
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (ev) => {
                  const file = ev.currentTarget.files?.[0];
                  ev.currentTarget.value = "";
                  setWeek(undefined);
                  accept(false);
                  message("");
                  if (!file) return;
                  try {
                    if (file.size > 16384) throw Error();
                    const proposal = parseWeek(await file.text()),
                      current = targetDays(store);
                    setDays(
                      current.length === proposal.sessions.length
                        ? current
                        : spacedDays(order, proposal.sessions.length),
                    );
                    setWeek(proposal);
                  } catch {
                    message(
                      "Propuesta no válida. Revisa el archivo de FitTrack.",
                    );
                  }
                }}
              />
            </label>
            {week && (
              <>
                <h3>
                  {week.sessions.length} días · {week.minutes} min ·{" "}
                  {week.reviewDays} días hasta revisar
                </h3>
                <p>{week.summary}</p>
                <p>
                  {week.gear.map((t) => gearNames[t] || t).join(" · ")}
                  {week.maxDumbbellLb
                    ? " · Hasta " + week.maxDumbbellLb + " lb por mano"
                    : ""}
                </p>
                <div className="choices">
                  {order.map((d) => (
                    <button
                      key={d}
                      aria-pressed={days.includes(d)}
                      onClick={() => {
                        setDays(
                          days.includes(d)
                            ? days.filter((n) => n !== d)
                            : [...days, d].sort(
                                (a, b) => mondayOrder(a) - mondayOrder(b),
                              ),
                        );
                        accept(false);
                      }}
                    >
                      {names[d]}
                    </button>
                  ))}
                </div>
                {week.sessions.map((s, i) => (
                  <div key={i}>
                    <strong>
                      {names[days[i]] || "Por asignar"} · {s.focus}
                      {s.circuit ? " · Circuito" : ""}
                    </strong>
                    <p>
                      {s.ids
                        .map((id) => label(lib.find((e) => e.id === id)!))
                        .join(" · ")}
                    </p>
                  </div>
                ))}
                <p>
                  La propuesta reemplaza los días y los intercambios previstos.
                  Mantiene el orden al moverlos, excluye saltos y ajusta los
                  días de avisos ya configurados. Puedes restaurar la semana
                  anterior. Tus metas y comidas se conservan.
                  {week.hideEnergy ? " Las calorías quedarán ocultas." : ""}
                </p>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(ev) => accept(ev.target.checked)}
                  />
                  Soy titular de esta cuenta y he revisado el equipo, las
                  restricciones y los días.
                </label>
                <button
                  className="btn primary"
                  disabled={!accepted || days.length !== week.sessions.length}
                  onClick={() => act(() => confirmWeek(store, week, days))}
                >
                  Confirmar mi semana
                </button>
                <button onClick={() => setWeek(undefined)}>Descartar</button>
              </>
            )}
          </>
        )}
        <p role="status">{msg}</p>
      </div>
    </details>
  );
}
