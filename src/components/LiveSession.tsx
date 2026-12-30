import { ClockTimer } from "./ClockTimer";
import { requestClockForSet } from "../lib/iphoneTimer";
import { rules } from "../lib/evidence";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Undo2,
} from "lucide-react";
import { type FitStore, type Row, seedId } from "../lib/store";
import { type Exercise } from "../data/training";
import { exerciseLibrary, profile } from "../lib/model";
import { formatTime } from "../lib/time";
import {
  defaultLoadBasis,
  loadLabels,
  normalizeLoad,
  type LoadBasis,
} from "../lib/loads";
import {
  elapsedSeconds,
  isOngoing,
  reopenWorkout,
  restRemaining,
  workoutChildren,
  sessionGear,
  lastSets,
  optionsFor,
  progression,
  updateSession,
} from "../lib/session";
import { Movement, label, Thumb } from "./Movement";
import { RemoveWorkout } from "./RemoveWorkout";
import { ConditioningBlock } from "./Workout";

type Props = {
  store: FitStore;
  row: Row;
  now: number;
  unit: "lb" | "kg";
  back: () => void;
  finish: (n: number) => void;
};
type Draft = {
  weight: string;
  reps: string;
  rir: string;
  good: boolean;
  basis: LoadBasis;
  bar: string;
  device: string;
  mode: string;
};
export function LiveSession({ store, row, now, unit, back, finish }: Props) {
  const [error, setError] = useState(""),
    [editing, setEditing] = useState(false);
  useEffect(() => {
    const warn = () => setError("El descanso sigue en FitTrack. Revisa las actividades en vivo en Ajustes del iPhone.");
    window.addEventListener("fittrack-ios-unavailable", warn);
    return () => window.removeEventListener("fittrack-ios-unavailable", warn);
  }, []);
  const d = row.data,
    all: Exercise[] = d.exercises || [],
    block = d.plan?.conditioning;
  const index = Math.min(d.currentIndex || 0, Math.max(0, all.length - 1)),
    e = all[index];
  const { sets } = workoutChildren(store, row.id);
  const count = sets.filter((s) => s.data.completed).length;
  const closed = !isOngoing(row);
  const paused = !closed && !!d.pausedAt;
  const elapsed = elapsedSeconds(row, Math.max(now, Date.now()));
  const left = restRemaining(row, Math.max(now, Date.now()));
  const patchSession = (patch: Record<string, unknown>) =>
    updateSession(store, row.id, patch, closed ? "edit" : "live");
  const lib = exerciseLibrary(store),
    prefs = profile(store).trainingPrefs;
  const guard = (action: () => void) => {
    try {
      action();
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la serie.",
      );
    }
  };
  const change = (patch: Record<string, unknown>) =>
    guard(() => {
      patchSession(patch);
    });
  function pause() {
    const at = Date.now();
    change(
      paused
        ? {
            pausedMs: (d.pausedMs || 0) + at - d.pausedAt,
            pausedAt: null,
            restUntil: left ? at + left * 1000 : 0,
          }
        : { pausedAt: at },
    );
  }
  function select(i: number) {
    change({ currentIndex: i });
    window.scrollTo(0, 0);
  }
  function end() {
    if (!count && !block) {
      setError("Confirma una serie o guarda la sesión como incompleta.");
      return;
    }
    const unfinished = all.some((item) => {
      const goal =
        (d.setCounts?.[item.id] ?? item.sets) -
        (d.removedSetNumbers?.[item.id]?.length ?? 0);
      return (
        !d.skipped?.includes(item.id) &&
        sets.filter((s) => s.data.exerciseId === item.id && s.data.completed)
          .length < goal
      );
    });
    if (
      unfinished &&
      !window.confirm(
        "Quedan series pendientes. ¿Finalizar ahora con las series confirmadas?",
      )
    )
      return;
    const stamp = new Date().toISOString();
    guard(() => {
      updateSession(store, row.id, {
        finishedAt: stamp,
        endedAt: stamp,
        elapsedSeconds: elapsed,
        strengthComplete: true,
        restUntil: null,
      });
      finish(count);
    });
  }
  const top = (
    <header className="live-top">
      <button aria-label="Volver sin perder la sesión" onClick={back}>
        <ArrowLeft />
      </button>
      <span>
        {block ? (
          "Por estaciones"
        ) : (
          <>
            <Timer size={17} />
            {formatTime(elapsed)}
          </>
        )}
      </span>
      <RemoveWorkout store={store} row={row} onRemoved={back} />
      {!block && !closed && (
        <button
          onClick={pause}
          aria-label={paused ? "Reanudar sesión" : "Pausar sesión"}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      )}
    </header>
  );
  const warning = (
    <>
      {closed && (
        <div className="review-workout">
          <div>
            <strong>Editar entrenamiento</strong>
            <small>El tiempo está detenido.</small>
          </div>
          <button
            onClick={() =>
              guard(() => {
                reopenWorkout(store, row.id);
              })
            }
          >
            <Play size={15} /> Reanudar
          </button>
        </div>
      )}
      {(error || store.error) && (
        <p className="notice" role="alert">
          {error || store.error}
        </p>
      )}
      {!store.online && (
        <p className="muted small">
          Sin conexión · Los cambios se guardan aquí.
        </p>
      )}
    </>
  );
  if (block)
    return (
      <main className="live">
        {top}
        {warning}
        <ConditioningBlock
          key={row.id + (closed ? "-edit" : "-live")}
          store={store}
          date={row.local_date!}
          plan={d.plan}
          catalog={lib}
          session={row}
          immersive
          onFinish={finish}
        />
      </main>
    );
  if (!e)
    return (
      <main className="live">
        {top}
        <p>Usa el registro detallado para recuperar esta sesión anterior.</p>
      </main>
    );
  const activeRows = sets.filter((s) => s.data.exerciseId === e.id);
  const n: number = d.setCounts?.[e.id] || e.sets;
  const numbers = Array.from({ length: n }, (_, i) => i + 1).filter(
    (i) => !d.removedSetNumbers?.[e.id]?.includes(i),
  );
  const active = numbers.find(
    (i) => !activeRows.some((r) => r.data.setNumber === i && r.data.completed),
  );
  const latest = lastSets(store, row, e),
    last = latest[0]?.data;
  const scale = unit === "kg" ? 2.2046226218 : 1;
  const display = (v?: number) =>
    v == null ? "" : String(Math.round((v / scale) * 100) / 100);
  const prior =
    activeRows
      .filter((r) => r.data.completed)
      .sort((a, b) => b.data.setNumber - a.data.setNumber)[0]?.data || last;
  const alternatives = optionsFor(e, lib, sessionGear(store)).filter(
    (x) => !prefs?.avoid?.includes(x.id) && !all.some((a) => a.id === x.id),
  );
  const basis: LoadBasis = e.bodyweight
    ? "total"
    : d.config?.[e.id]?.basis ||
      prior?.loadBasis ||
      (prior ? "total" : defaultLoadBasis(e.id));
  const device = d.config?.[e.id]?.device ?? prior?.equipment ?? "";
  const bar = d.config?.[e.id]?.bar ?? display(prior?.barWeightLb);
  const compatible =
    prior &&
    basis === (prior.loadBasis || "total") &&
    device === (prior.equipment || "") &&
    (basis !== "bar_sides" || bar === display(prior.barWeightLb));
  const suggested =
    basis === "bar_sides" && bar !== display(last?.barWeightLb)
      ? undefined
      : progression(e, latest, basis, device, d.returning);
  const configure = (patch: Record<string, unknown>) =>
    change({
      config: { ...d.config, [e.id]: { basis, device, bar, ...patch } },
    });
  function draft(number: number): Draft {
    const saved = activeRows.find((s) => s.data.setNumber === number)?.data;
    const manual = d.drafts?.[e.id]?.[number];
    const previous = saved || (compatible ? prior : undefined);
    return {
      basis: saved?.loadBasis || (saved ? "total" : basis),
      device: saved?.equipment ?? device,
      bar: saved ? display(saved.barWeightLb) : bar,
      weight:
        display(previous?.enteredWeightLb ?? previous?.weightLb) ||
        (e.bodyweight ? "0" : ""),
      reps: String(previous?.reps ?? e.minReps),
      rir: String(saved?.rir ?? ""),
      good: saved?.techniqueGood === true,
      mode: previous?.bodyweightMode || "additional",
      ...manual,
    };
  }
  function edit(number: number, patch: Partial<Draft>) {
    change({
      drafts: {
        ...d.drafts,
        [e.id]: {
          ...d.drafts?.[e.id],
          [number]: { ...d.drafts?.[e.id]?.[number], ...patch },
        },
      },
    });
  }
  function record(number: number, saved?: Row) {
    guard(() => {
      const v = draft(number),
        weight = Number(v.weight.replace(",", ".")),
        reps = Number(v.reps),
        rir = v.rir === "" ? null : Number(v.rir);
      const dirty = !!d.drafts?.[e.id]?.[number];
      const undo = saved?.data.completed && !dirty;
      if (
        !undo &&
        (!v.weight.trim() ||
          !Number.isInteger(reps) ||
          reps < 1 ||
          reps > 500 ||
          (rir != null && (!Number.isFinite(rir) || rir < 0 || rir > 10)))
      )
        throw Error("Revisa el peso, las repeticiones y el esfuerzo.");
      if (
        !undo &&
        prefs?.maxDumbbellLb &&
        v.basis === "per_hand" &&
        weight * scale > prefs.maxDumbbellLb + 0.02
      )
        throw Error(
          "Esta carga supera las mancuernas disponibles en tu perfil.",
        );
      const stamp = new Date();
      const newSet = !closed && !paused && !saved?.data.completed;
      const restSeconds = d.restSeconds ?? 90;
      const restUntil =
        newSet && restSeconds > 0 ? stamp.getTime() + restSeconds * 1000 : 0;
      store.transaction(() => {
        if (undo) store.remove("workout_sets", saved!);
        else
          store.save(
            "workout_sets",
            {
              exerciseId: e.id,
              exerciseName: label(e),
              exerciseSnapshot: e,
              setNumber: number,
              completed: true,
              completedAt: saved?.data.completedAt || stamp.toISOString(),
              reps,
              rir,
              techniqueGood: v.good || null,
              equipment: v.device,
              bodyweightMode: e.bodyweight ? v.mode : null,
              ...normalizeLoad(
                weight * scale,
                v.basis,
                v.bar.trim()
                  ? Number(v.bar.replace(",", ".")) * scale
                  : undefined,
              ),
            },
            {
              id:
                saved?.id ||
                seedId(store.userId, row.id + ":" + e.id + ":set:" + number),
              session_id: row.id,
              local_date: row.local_date,
            },
          );
        patchSession({
          drafts: {
            ...d.drafts,
            [e.id]: { ...d.drafts?.[e.id], [number]: null },
          },
          ...(newSet || (!closed && undo) ? { restUntil } : {}),
        });
      });
      if (restUntil) requestClockForSet(store.userId, restUntil);
    });
  }
  function swap(id: string) {
    const to = lib.find((a) => a.id === id);
    if (!to || activeRows.some((r) => r.data.completed)) return;
    const next = all.map((a) => (a.id === e.id ? { ...to, sets: e.sets } : a));
    change({
      exercises: next,
      plan: { ...d.plan, exerciseIds: next.map((a) => a.id) },
    });
  }
  const nextIndex = index + 1;
  const next = all[nextIndex];
  return (
    <main
      className={"live" + (editing ? " typing" : "")}
      onFocus={(ev) => {
        if (
          ev.target instanceof HTMLInputElement ||
          ev.target instanceof HTMLTextAreaElement
        ) {
          const field = ev.target;
          setEditing(true);
          setTimeout(() => {
            if (document.activeElement === field)
              field.scrollIntoView({ block: "center" });
          }, 250);
        }
      }}
      onBlur={() => {
        // Keep controls still between pointerdown, focus transfer and click.
        setTimeout(() => {
          if (!document.activeElement?.matches(".live input,.live textarea"))
            setEditing(false);
        }, 240);
      }}
    >
      {top}
      {warning}
      <Movement key={e.id} exercise={e} paused={paused || editing} />
      <div className="live-name">
        <div>
          <p>
            {index + 1} / {all.length} · {e.minReps}–{e.maxReps} reps
            {e.unilateral ? " por lado" : ""}
          </p>
          <h1>{label(e)}</h1>
          <small>{e.muscles}</small>
        </div>
      </div>
      <div className="last-mark">
        {last
          ? "Última marca · " +
            display(last.enteredWeightLb ?? last.weightLb) +
            " " +
            unit +
            " × " +
            last.reps +
            " · " +
            loadLabels[(last.loadBasis || "total") as LoadBasis]
          : "Sin marca previa · Elige una carga cómoda"}
      </div>
      {paused ? (
        <button className="cta" onClick={pause}>
          <Play />
          Reanudar sesión
        </button>
      ) : (
        <>
          {suggested &&
            active &&
            compatible &&
            !d.drafts?.[e.id]?.[active] &&
            (!prefs?.maxDumbbellLb ||
              basis !== "per_hand" ||
              suggested <= prefs.maxDumbbellLb) && (
              <details className="tip">
                <summary>
                  Sugerencia · {display(suggested)} {unit} · ¿Por qué?
                </summary>
                <p>
                  Alcanzaste el máximo de repeticiones en todas las series, con
                  buena técnica y dos o más en reserva. Si el equipo lo permite,
                  prueba el incremento más pequeño. Puedes mantener tu marca.{" "}
                  <a href={rules.load.source} target="_blank" rel="noreferrer">
                    Regla práctica · carga ↗
                  </a>
                </p>
                <button
                  className="text-btn"
                  onClick={() => edit(active, { weight: display(suggested) })}
                >
                  Usar sugerencia
                </button>
              </details>
            )}
          <details className="load-options" key={"opts" + e.id}>
            <summary>
              {e.bodyweight
                ? "Peso corporal · resistencia adicional o asistencia"
                : loadLabels[basis]}{" "}
              · Ajustar
            </summary>
            {!e.bodyweight && (
              <label className="field">
                Cómo anotas la carga
                <select
                  value={basis}
                  onChange={(ev) => configure({ basis: ev.target.value })}
                >
                  {Object.entries(loadLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              Equipo para comparar
              <input
                value={device}
                placeholder="Nombre de la máquina o equipo"
                onChange={(ev) => configure({ device: ev.target.value })}
              />
            </label>
            <p>{e.weightNote}</p>
          </details>
          {basis === "bar_sides" && (
            <label className="bar-weight">
              Barra o Smith real ({unit})
              <input
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="—"
                value={bar}
                onChange={(ev) => configure({ bar: ev.target.value })}
              />
            </label>
          )}
          <div className="live-grid legend">
            <span>Serie</span>
            <span>
              {basis === "per_hand"
                ? "Por mano"
                : basis.includes("side")
                  ? "Por lado"
                  : "Peso"}{" "}
              ({unit})
            </span>
            <span>Reps</span>
            <Check size={15} />
          </div>
          {numbers.map((i) => {
            const v = draft(i),
              saved = activeRows.find((r) => r.data.setNumber === i),
              done = !!saved?.data.completed,
              dirty = !!d.drafts?.[e.id]?.[i];
            return (
              <div
                key={e.id + i}
                className={
                  "entry" +
                  (i === active ? " current" : "") +
                  (done && !dirty ? " confirmed" : "")
                }
              >
                <div className="live-grid">
                  <span>{i}</span>
                  <input
                    aria-label={"Peso serie " + i}
                    inputMode="decimal"
                    placeholder="—"
                    value={v.weight}
                    onFocus={(ev) => ev.target.select()}
                    onChange={(ev) => edit(i, { weight: ev.target.value })}
                  />
                  <input
                    aria-label={"Repeticiones serie " + i}
                    inputMode="numeric"
                    value={v.reps}
                    onFocus={(ev) => ev.target.select()}
                    onChange={(ev) => edit(i, { reps: ev.target.value })}
                  />
                  <button
                    aria-label={
                      (done
                        ? dirty
                          ? "Actualizar"
                          : "Deshacer"
                        : "Confirmar") +
                      " serie " +
                      i
                    }
                    onClick={() => {
                      record(i, saved);
                      setEditing(false);
                    }}
                  >
                    {done && !dirty ? <Undo2 size={19} /> : <Check size={24} />}
                  </button>
                </div>
                {done && (
                  <small>
                    {dirty ? "Toca ✓ para guardar" : "✓ Confirmada"} ·{" "}
                    {loadLabels[v.basis]}
                  </small>
                )}
                <details>
                  <summary>
                    Esfuerzo y técnica{v.good ? " · Buena técnica" : ""}
                    {v.rir ? " · RIR " + v.rir : ""}
                  </summary>
                  <label>
                    Repeticiones en reserva
                    <input
                      value={v.rir}
                      min="0"
                      max="10"
                      type="number"
                      inputMode="numeric"
                      onChange={(ev) => edit(i, { rir: ev.target.value })}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={v.good}
                      onChange={(ev) => edit(i, { good: ev.target.checked })}
                    />{" "}
                    Buena técnica
                  </label>
                  {e.bodyweight && (
                    <select
                      aria-label="Modo de peso corporal"
                      value={v.mode}
                      onChange={(ev) => edit(i, { mode: ev.target.value })}
                    >
                      <option value="additional">Peso adicional</option>
                      <option value="assistance">Asistencia</option>
                    </select>
                  )}
                </details>
              </div>
            );
          })}
          {left > 0 && (
            <div className="breakbar">
              <Timer size={17} />
              Descanso <b role="timer">{formatTime(left)}</b>
              <button
                onClick={() => change({ restUntil: d.restUntil + 15000 })}
              >
                +15 s
              </button>
              <button onClick={() => change({ restUntil: 0 })}>Saltar</button>
            </div>
          )}
          {!closed && !!d.restUntil && !left && (
            <div className="rest-ready" role="status">
              <Check size={16} /> Descanso terminado
            </div>
          )}
          {!closed && left > 0 && (
            <ClockTimer
              userId={store.userId}
              seconds={left}
              until={d.restUntil}
            />
          )}
          <div className="live-tools">
            <button
              onClick={() =>
                change({ setCounts: { ...d.setCounts, [e.id]: n + 1 } })
              }
            >
              <Plus size={16} />
              Serie
            </button>
            {!closed && (
              <label>
                <Timer size={16} />
                <select
                  aria-label="Descanso automático"
                  value={d.restSeconds ?? 90}
                  onChange={(ev) => change({ restSeconds: +ev.target.value })}
                >
                  {[0, 30, 60, 90, 120, 180].map((t) => (
                    <option key={t} value={t}>
                      {t ? t + " s" : "Sin pausa"}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="session-actions">
            {next && (
              <button
                className="cta next-exercise"
                onClick={() => select(nextIndex)}
              >
                <span>
                  Siguiente ejercicio <small>{label(next)}</small>
                </span>
                <ChevronRight size={21} />
              </button>
            )}
            {closed ? (
              <button
                className={next ? "finish-secondary" : "cta"}
                onClick={back}
              >
                <Check size={18} /> Volver al registro
              </button>
            ) : (
              <button
                className={next ? "finish-secondary" : "cta"}
                disabled={!count}
                onClick={end}
              >
                <Check size={18} /> Finalizar entrenamiento · {count}{" "}
                {count === 1 ? "serie" : "series"}
              </button>
            )}
          </div>
          <nav className="filmstrip" aria-label="Ejercicios de la sesión">
            {all.map((x, i) => (
              <button
                aria-current={i === index ? "step" : undefined}
                key={x.id}
                onClick={() => select(i)}
                aria-label={i + 1 + " · " + label(x)}
              >
                <Thumb e={x} />
                <b>{i + 1}</b>
              </button>
            ))}
          </nav>
          <details className="load-options" key={"swap" + e.id}>
            <summary>Sustituir ejercicio</summary>
            {activeRows.some((r) => r.data.completed) ? (
              <p>Deshaz las series confirmadas antes de sustituir.</p>
            ) : alternatives.length ? (
              alternatives.map((a) => (
                <button className="swap" key={a.id} onClick={() => swap(a.id)}>
                  {label(a)}
                  <RotateCcw size={16} />
                </button>
              ))
            ) : (
              <p>Sin alternativas compatibles con este equipo.</p>
            )}
            <p>Cada variante conserva su propia carga.</p>
          </details>
          <details className="load-options">
            <summary>{closed ? "Notas" : "Notas y cierre parcial"}</summary>
            <textarea
              aria-label="Notas"
              value={d.notes || ""}
              onChange={(ev) => change({ notes: ev.target.value })}
            />
            {!closed && (
              <button
                onClick={() =>
                  guard(() => {
                    const at = new Date().toISOString();
                    updateSession(store, row.id, {
                      finishedAt: at,
                      endedAt: at,
                      strengthComplete: false,
                      restUntil: null,
                      elapsedSeconds: elapsed,
                    });
                    back();
                  })
                }
              >
                <SkipForward size={16} /> Guardar sin completar
              </button>
            )}
          </details>
        </>
      )}
    </main>
  );
}
