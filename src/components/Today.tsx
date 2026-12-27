import { useState, type ReactNode } from "react";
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
import { profile } from "../lib/model";
import { dateLabel, shiftDate, weekday, prDate } from "../lib/time";
import {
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
  go,
  children,
}: Props) {
  const p = profile(store),
    prefs = p.trainingPrefs || {},
    plan = planOn(store, date);
  const latest = openSession(store),
    current = latest?.data;
  const lastDate = store
    .list("workout_sessions")
    .filter((r) => complete(r) && r.local_date! < date)
    .map((r) => r.local_date!)
    .sort()
    .at(-1);
  const gap = !!lastDate && lastDate <= shiftDate(date, -14);
  const [minutes, setMinutes] = useState<number>(
    prefs.minutes || p.personalization?.minutes || 30,
  );
  const [other, setOther] = useState(false),
    [light, setLight] = useState(gap),
    [error, setError] = useState("");
  const [move, setMove] = useState(false),
    [dest, setDest] = useState(shiftDate(date, 1));
  const [external, setExternal] = useState(false);
  const blocked = p.guideBlocked || prefs.alarm;
  const done = store.list("workout_sessions", date).some(complete);
  const work = prepare(store, plan, minutes, light);
  const strength = !!latest || (plan.type === "strength" && !blocked);
  const exs: typeof work.exercises = current?.exercises || work.exercises;
  const block = current?.plan?.conditioning || work.plan.conditioning;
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
    if (latest) {
      run(latest);
      return;
    }
    if (blocked) {
      go("history");
      return;
    }
    if (!strength) {
      go("workout");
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
        <div key={e.id} className="line-item">
          <div className="thumb">
            <Thumb e={e} />
          </div>
          <div>
            <strong>{label(e)}</strong>
            <p>
              {block
                ? block.rounds + " vueltas · " + block.workSeconds + " s"
                : e.sets + " series · " + e.minReps + "–" + e.maxReps + " reps"}
            </p>
          </div>
          <span>{String(i + 1).padStart(2, "0")}</span>
        </div>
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
          className="hero"
          style={{
            backgroundImage:
              'url("' +
              import.meta.env.BASE_URL +
              (strength ? "strength" : "outdoors") +
              '.jpg")',
          }}
        >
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
                ? "Guía en pausa hasta recibir orientación profesional"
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
        {blocked && (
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
          </div>
        )}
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
              activar y practicar.{" "}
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
            <a
              href="https://acsm.org/resistance-training-guidelines-update-2026/"
              target="_blank"
              rel="noreferrer"
            >
              ACSM · Principios generales ↗
            </a>
          </details>
        )}
        {training && strength && items}
      </div>
      <div className="home-side">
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
                aria-label={dateLabel(value) + (ok ? ", completado" : "")}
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
