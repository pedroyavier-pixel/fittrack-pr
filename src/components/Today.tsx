import { RemoveWorkout, sessionLabel } from "./RemoveWorkout";
import { HomeProgress } from "./HomeProgress";
import { Box } from "lucide-react";
import { poster } from "../rig/assets";
import { rules } from "../lib/evidence";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  Check,
  ChevronRight,
  Clock3,
  Dumbbell,
  Flame,
  Play,
  SlidersHorizontal,
} from "lucide-react";
import { type FitStore, type Row, seedId } from "../lib/store";
import { Library } from "./Library";
import { type Exercise } from "../data/training";
import { profile, exerciseLibrary } from "../lib/model";
import { dateLabel, shiftDate, weekday, prDate } from "../lib/time";
import {
  canUsePlayer,
  sessionGear,
  complete,
  launch,
  monday,
  moveDay,
  openSession,
  planOn,
  prepare,
  targetDays,
  weekCount,
} from "../lib/session";
import { label, Thumb, OfflineClips } from "./Movement";
import { cardioLabel } from "../data/conditioning";
import { FrequencyAdvice } from "./FrequencyAdvice";
import { NamePrompt } from "./NamePrompt";
import { NutritionBars } from "./Nutrition";

type Props = {
  store: FitStore;
  date: string;
  today: string;
  select: (v: string) => void;
  customize: () => void;
  run: (r: Row) => void;
  training: boolean;
  onDuration?: (duration: { minutes: number; light: boolean }) => void;
  go: (v: "workout" | "history" | "settings" | "progress" | "meals") => void;
  children?: ReactNode;
};
export function Today({
  store,
  date,
  today,
  select,
  customize,
  run,
  training,
  onDuration,
  go,
  children,
}: Props) {
  const p = profile(store),
    prefs = p.trainingPrefs || {},
    plan = planOn(store, date);
  const [library, setLibrary] = useState<{ exercise?: Exercise }>();
  const latest = p.guideBlocked || prefs.alarm ? undefined : openSession(store),
    current = latest?.data;
  const lastDate = store
    .list("workout_sessions")
    .filter((r) => complete(r) && r.local_date! < date)
    .map((r) => r.local_date!)
    .sort()
    .at(-1);
  const gap =
    (!!lastDate && lastDate <= shiftDate(date, -14)) ||
    (prefs.recent === "Tras una pausa" &&
      (!lastDate || lastDate < prefs.updated));
  const [minutes, setMinutes] = useState<number>(
    location.hash === "#short"
      ? 12
      : prefs.minutes || p.personalization?.minutes || 30,
  );
  useEffect(() => {
    const shorter = () => setMinutes(12);
    if (location.hash === "#short") history.replaceState(null, "", "#today");
    window.addEventListener("fittrack-short", shorter);
    return () => window.removeEventListener("fittrack-short", shorter);
  }, []);
  const [other, setOther] = useState(false),
    [light, setLight] = useState(gap),
    [error, setError] = useState("");
  useEffect(() => {
    onDuration?.({ minutes, light });
  }, [onDuration, minutes, light]);
  const [move, setMove] = useState(false),
    [dest, setDest] = useState(shiftDate(date, 1));
  const [external, setExternal] = useState(false);
  const blocked = p.guideBlocked || prefs.alarm;
  const sessions = store.list("workout_sessions", date);
  const done = sessions.some(complete);
  const work = prepare(store, plan, minutes, light);
  const strength = !blocked && (!!latest || plan.type === "strength");
  const exs: typeof work.exercises = current?.exercises || work.exercises;
  const highlight = strength && exs[0] && poster(exs[0].id);
  const block = current ? current.plan?.conditioning : work.plan.conditioning;
  const title = blocked ? "Registro manual" : current?.title || plan.title;
  const [main, detail] = title.split(" · ");
  const focus =
    detail ||
    (!current && plan.focus !== title && plan.focus) ||
    exs
      .slice(0, 3)
      .map((e) => e.muscles.split(" · ")[0])
      .join(", ");
  const target = targetDays(store).length,
    count = weekCount(store, date);
  const total = current?.plannedSeconds || work.seconds;
  const series = exs.map(
    (e) =>
      (current?.setCounts?.[e.id] ?? e.sets) -
      (current?.removedSetNumbers?.[e.id]?.length || 0),
  );
  const invalid = !Number.isInteger(minutes) || minutes < 6 || minutes > 180;
  function act(fn: () => void) {
    try {
      setError("");
      fn();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Revisa la fecha y vuelve a intentarlo.",
      );
    }
  }
  function start() {
    if (blocked) {
      go("history");
      return;
    }
    if (latest) {
      run(latest);
      return;
    }

    if (!strength) {
      go("workout");
      requestAnimationFrame(() =>
        document
          .querySelector(".more-training")
          ?.scrollIntoView({ block: "start" }),
      );
      return;
    }
    act(() => run(launch(store, date, work)));
  }
  function confirmExternal() {
    if (done || latest || date > today) return;
    const at = new Date().toISOString();
    store.save(
      "workout_sessions",
      {
        title: "Fuerza fuera de FitTrack",
        plan: { ...plan, type: "strength" },
        exercises: [],
        externalStrength: true,
        strengthComplete: true,
        startedAt: at,
        finishedAt: at,
        endedAt: at,
      },
      { id: seedId(store.userId, "external:" + date), local_date: date },
    );
    setExternal(false);
  }
  const items = (
    <div className="lineup">
      {exs.map((e, i) => (
        <button
          key={e.id}
          className="line-item"
          onClick={() => setLibrary({ exercise: e })}
        >
          <div className="thumb">
            <Thumb e={e} />
          </div>
          <div>
            <strong>{label(e)}</strong>
            <p>
              {block
                ? block.rounds + " vueltas · " + block.workSeconds + " s"
                : series[i] +
                  (series[i] === 1 ? " serie · " : " series · ") +
                  e.minReps +
                  "–" +
                  e.maxReps +
                  " reps"}
            </p>
          </div>
          <span>{String(i + 1).padStart(2, "0")}</span>
        </button>
      ))}
      <OfflineClips exercises={exs} />
    </div>
  );
  return (
    <div className="today-layout">
      <div className="today-heading">
        <div>
          <h1>
            {training
              ? "Entrenar"
              : p.name && p.name !== "Atleta"
                ? "Hola, " + p.name.split(" ")[0]
                : "Hoy"}
          </h1>
          <p>{dateLabel(date)}</p>
        </div>
        <label className="calendar-btn">
          <CalendarDays size={20} />
          <input
            aria-label="Seleccionar fecha del registro"
            type="date"
            value={date}
            onChange={(e) => e.target.value && select(e.target.value)}
          />
        </label>
      </div>
      <div className="home-main">
        <section
          className={"hero" + (highlight ? " art" : "")}
          style={{
            backgroundImage: highlight
              ? undefined
              : 'url("' +
                import.meta.env.BASE_URL +
                (strength ? "strength" : "outdoors") +
                '.jpg")',
          }}
        >
          {highlight && (
            <>
              <img className="hero-figure" src={highlight} alt="" />
              <button
                className="hero-open"
                aria-label={"Ver en 3D · " + label(exs[0])}
                onClick={() => setLibrary({ exercise: exs[0] })}
              >
                <Box size={22} />
              </button>
            </>
          )}
          <div className="hero-shade" />
          <span className="hero-tag">
            <i />
            {latest
              ? "EN CURSO · " + latest.local_date
              : blocked
                ? "TU ESPACIO"
                : done
                  ? "COMPLETADO"
                  : block
                    ? block.format.toUpperCase()
                    : strength
                      ? "FUERZA"
                      : plan.type === "rest"
                        ? "DESCANSO"
                        : "MOVIMIENTO"}
          </span>
          <div className="hero-copy">
            <h2>{main}</h2>
            <p>
              {blocked
                ? p.manualOnly && !prefs.alarm
                  ? "Tu registro está listo. Configura la guía cuando quieras."
                  : "Guía en pausa hasta recibir orientación profesional"
                : strength
                  ? focus
                  : plan.cardio?.length
                    ? plan.cardio.map((c) => cardioLabel(c.kind)).join(" · ")
                    : "Caminata o movilidad opcional"}
            </p>
            {strength && exs.length > 0 && !invalid && (
              <div>
                <Clock3 size={16} />
                {Math.ceil(total / 60)} min aprox. <i />
                <Dumbbell size={17} />
                {exs.length} {block ? "estaciones" : "ejercicios"}
              </div>
            )}
          </div>
        </section>
        {!latest && strength && (
          <>
            <div className="section-head">
              <h2>Tiempo disponible</h2>
              <button onClick={() => setMove(!move)}>
                <CalendarClock size={16} />
                Mover día
              </button>
            </div>
            <div className="durations">
              {[12, 25, 30, 45].map((t) => (
                <button
                  key={t}
                  aria-pressed={minutes === t && !other}
                  onClick={() => {
                    setOther(false);
                    setMinutes(t);
                  }}
                >
                  {t} <small>min</small>
                </button>
              ))}
              <button
                aria-pressed={other || ![12, 25, 30, 45].includes(minutes)}
                onClick={() => setOther(!other)}
              >
                Otro
              </button>
            </div>
            {other && (
              <label className="bar-weight">
                Minutos (6 a 180)
                <input
                  autoFocus
                  type="number"
                  inputMode="numeric"
                  min="6"
                  max="180"
                  value={minutes || ""}
                  onChange={(ev) => setMinutes(+ev.target.value)}
                />
              </label>
            )}
            {!block && !invalid && series.length > 0 && (
              <div className="volume-line" aria-live="polite">
                <strong>
                  {series.reduce((a, b) => a + b, 0)}{" "}
                  {series.length === 1 && series[0] === 1 ? "serie" : "series"}{" "}
                  en total
                </strong>
                <span>
                  {Math.min(...series) === Math.max(...series)
                    ? series[0] +
                      (series[0] === 1 ? " serie" : " series") +
                      " por ejercicio"
                    : "Series ajustadas al tiempo"}
                </span>
              </div>
            )}
            {gap && (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={light}
                  onChange={() => setLight(!light)}
                />
                Retomar con menos series tras la pausa
              </label>
            )}
            {!exs.length && (
              <p className="notice">
                La sesión no cabe con este tiempo y equipo. Revisa tus
                preferencias.
              </p>
            )}
          </>
        )}
        {blocked && (!p.manualOnly || prefs.alarm) && (
          <p role="alert" className="notice">
            Si tienes dolor en el pecho, desmayo o dificultad inusual para
            respirar, detente y busca atención médica. Ante una emergencia,
            llama al 911.
          </p>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {(!training || strength) && (
          <div className="start-wrap">
            <button
              className="cta"
              onClick={start}
              disabled={!latest && strength && (invalid || !exs.length)}
            >
              {strength ? (
                <Play size={19} fill="currentColor" />
              ) : (
                <ArrowRight />
              )}
              {latest
                ? "Continuar"
                : blocked
                  ? "Abrir historial"
                  : strength
                    ? done
                      ? "Empezar otra sesión"
                      : "Empezar"
                    : "Registrar actividad"}
            </button>
            {latest && (
              <RemoveWorkout key={latest.id} store={store} row={latest} />
            )}
          </div>
        )}
        {sessions
          .filter((session) => session.id !== latest?.id)
          .map((session) => (
            <div key={session.id} className="saved-workout">
              <button onClick={() => go("history")}>
                <strong>{session.data.title || "Entrenamiento"}</strong>
                <small>{sessionLabel(session, true)}</small>
              </button>
              {!blocked && canUsePlayer(session) && (
                <button className="edit-workout" onClick={() => run(session)}>
                  Editar
                </button>
              )}
              <RemoveWorkout store={store} row={session} />
            </div>
          ))}
        {!strength && !blocked && (
          <button className="text-btn" onClick={() => setMove(!move)}>
            Intercambiar con un día de fuerza
          </button>
        )}
        {move && (
          <div className="push-card stack">
            <label className="field">
              Intercambiar el plan de {date} con
              <input
                type="date"
                value={dest}
                min={today}
                onChange={(ev) => setDest(ev.target.value)}
              />
            </label>
            {dest && <p>{planOn(store, dest).title}</p>}
            <button
              className="btn primary"
              disabled={!dest || dest === date || dest < today}
              onClick={() =>
                act(() => {
                  moveDay(store, date, dest);
                  select(strength ? dest : date);
                  setMove(false);
                })
              }
            >
              Confirmar intercambio
            </button>
          </div>
        )}
        {strength && !latest && (
          <details className="why">
            <summary>¿Por qué esta sesión?</summary>
            <p>
              {plan.rationale ||
                "Se conserva la selección de tu guía para comparar sesiones."}
            </p>
            <p>
              Dispones de {minutes} min. Reserva {work.warmup / 60} min para
              movilidad y práctica.{" "}
              {block
                ? "Las estaciones incluyen trabajo y pausa."
                : "El cálculo incluye 45 s de transición por ejercicio, 45 s por serie (90 s si es unilateral) y " +
                  work.rest +
                  " s de pausa entre series."}
            </p>
            <p>
              {work.omitted.length
                ? "Se quitaron o sustituyeron por tiempo o equipo: " +
                  work.omitted.join(", ") +
                  ". "
                : ""}
              Con menos tiempo se reducen series o actividades. El volumen puede
              variar.
            </p>
            <a href={rules.budget.source} target="_blank" rel="noreferrer">
              Presupuesto de tiempo · Regla práctica · ACSM ↗
            </a>
          </details>
        )}
        {training && strength && items}
        {training && !blocked && (
          <button className="btn ghost" onClick={() => setLibrary({})}>
            Biblioteca de ejercicios <ChevronRight size={18} />
          </button>
        )}
        {library && !blocked && (
          <Library
            initial={library.exercise}
            items={exerciseLibrary(store)}
            tools={sessionGear(store)}
            avoid={prefs.avoid}
            onClose={() => setLibrary(undefined)}
          />
        )}
      </div>
      <div className="home-side">
        {!training && (
          <HomeProgress
            key={date}
            store={store}
            date={date}
            target={target}
            open={() => go("progress")}
          />
        )}
        <div className="section-head">
          <h2>Tu semana</h2>
          <button onClick={() => go("progress")}>
            <Flame size={16} />
            {count} de {target} · fuerza
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="days">
          {Array.from({ length: 7 }, (_, i) => {
            const value = shiftDate(monday(date), i),
              ok = store.list("workout_sessions", value).some(complete);
            return (
              <button
                key={value}
                onClick={() => select(value)}
                aria-pressed={value === date}
                aria-label={
                  "LMMJVSD"[i] +
                  (ok ? "" : String(Number(value.slice(-2)))) +
                  " · " +
                  dateLabel(value) +
                  (ok ? ", completado" : "")
                }
                className={ok ? "done" : ""}
              >
                <span>{"LMMJVSD"[i]}</span>
                <b>{ok ? <Check size={16} /> : Number(value.slice(-2))}</b>
                <i
                  className={
                    planOn(store, value).type === "strength" ? "planned" : ""
                  }
                />
              </button>
            );
          })}
        </div>
        {date !== today && (
          <button className="text-btn" onClick={() => select(today)}>
            Volver a hoy
          </button>
        )}
        {!training && strength && (
          <>
            <div className="section-head">
              <h2>Ejercicios</h2>
              <button onClick={() => go("workout")}>
                Ver rutina <ChevronRight size={16} />
              </button>
            </div>
            {items}
          </>
        )}
        {prefs.reviewOn && prefs.reviewOn <= today && (
          <button className="muted-action" onClick={() => go("progress")}>
            Revisa los resultados de tu programa <ArrowRight size={16} />
          </button>
        )}
        {children}
        {!done && !latest && date <= today && !blocked && (
          <button
            className="muted-action"
            onClick={() => setExternal(!external)}
          >
            Ya entrené fuera de FitTrack
          </button>
        )}
        {external && (
          <button className="btn primary" onClick={() => act(confirmExternal)}>
            Confirmar sesión de fuerza equivalente
          </button>
        )}
        {!training && (
          <>
            <div className="section-head">
              <h2>Comidas</h2>
              <button onClick={() => go("meals")}>
                Registrar <ChevronRight size={16} />
              </button>
            </div>
            <NutritionBars store={store} date={date} />
          </>
        )}
        <div className="section-head">
          <button onClick={customize}>
            <SlidersHorizontal size={17} />
            Personalizar mi guía
          </button>
          <button onClick={() => go("history")}>
            Historial
            <ArrowRight size={15} />
          </button>
        </div>
        <NamePrompt store={store} />
        {p.frequencyRecommendation && !blocked && (
          <details className="why">
            <summary>Frecuencia semanal</summary>
            <FrequencyAdvice advice={p.frequencyRecommendation} compact />
          </details>
        )}
      </div>
    </div>
  );
}
