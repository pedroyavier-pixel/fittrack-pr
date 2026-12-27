import { useState } from "react";
import { type FitStore, type Row } from "../lib/store";
import { profile, exerciseLibrary } from "../lib/model";
import {
  monday,
  patchProfile,
  complete,
  weekCount,
  targetDays,
  gear,
  gearNames,
  machine,
} from "../lib/session";
import { shiftDate, prDate } from "../lib/time";
import { label } from "./Movement";
import { rules, reviewInfo } from "../lib/evidence";

export function Preferences({ store }: { store: FitStore }) {
  const p = profile(store),
    lib = exerciseLibrary(store);
  const [v, set] = useState({ ...p.trainingPrefs });
  const update = (patch: Record<string, unknown>) => {
    set({ ...v, ...patch });
    setMsg("");
  };
  const [msg, setMsg] = useState("");
  const missing = [
    "place",
    "recent",
    "priority",
    "impact",
    "minutes",
    "gear",
  ].filter(
    (k) =>
      v[k] == null &&
      (k !== "gear" || !p.personalization?.equipment) &&
      (k !== "minutes" || !p.personalization?.minutes) &&
      (k !== "impact" || !p.personalization?.impactTolerance),
  );
  const [all, setAll] = useState(!missing.length);
  const choices = (key: string, title: string, options: string[]) =>
    (all ||
      missing.includes(key) ||
      (v[key] != null && p.trainingPrefs?.[key] == null)) && (
      <fieldset>
        <legend>{title}</legend>
        <div className="choices">
          {[...options, "Otro", "No sé"].map((value) => (
            <button
              key={value}
              aria-pressed={v[key] === value}
              onClick={() => update({ [key]: value })}
            >
              {value}
            </button>
          ))}
        </div>
        {v[key] === "Otro" && (
          <input
            aria-label={title + " · Otra opción"}
            value={v[key + "Other"] || ""}
            onChange={(ev) => update({ [key + "Other"]: ev.target.value })}
          />
        )}
      </fieldset>
    );
  const equipment = Array.from(new Set(lib.flatMap(gear))).filter(
    (id) => id !== "bodyweight",
  );
  const ready =
    (!v.minutes ||
      (Number.isInteger(v.minutes) && v.minutes >= 6 && v.minutes <= 180)) &&
    (!v.maxDumbbellLb || (v.maxDumbbellLb > 0 && v.maxDumbbellLb <= 3000));
  return (
    <>
      <details className="review-card">
        <summary>
          Preferencias de entrenamiento{" "}
          {missing.length ? "· " + missing.length + " por revisar" : ""}
        </summary>
        <div className="stack">
          <p>
            Opcional. Conserva tu guía y ajusta las próximas sesiones. Omite lo
            que no quieras responder.
          </p>
          {choices("place", "¿Dónde entrenas?", [
            "Gimnasio",
            "Casa",
            "Parque",
            "Cancha",
            "Piscina",
          ])}
          {choices("recent", "Actividad reciente", [
            "Regular",
            "Poca",
            "Tras una pausa",
          ])}
          {choices("priority", "¿Qué quieres priorizar?", [
            "Equilibrio",
            "Espalda",
            "Hombros",
            "Brazos",
            "Piernas",
            "Movilidad",
          ])}
          {choices("impact", "Impacto", ["Sin saltos", "Lo tolero"])}
          {(all ||
            missing.includes("minutes") ||
            (v.minutes != null && p.trainingPrefs?.minutes == null)) && (
            <label className="field">
              Tiempo habitual en minutos
              <input
                type="number"
                inputMode="numeric"
                min="6"
                max="180"
                placeholder={String(p.personalization?.minutes || "")}
                value={v.minutes || ""}
                onChange={(ev) => update({ minutes: +ev.target.value || null })}
              />
            </label>
          )}
          {(all ||
            missing.includes("gear") ||
            (v.gear != null && p.trainingPrefs?.gear == null)) && (
            <details>
              <summary>Equipo disponible</summary>
              <p>
                Deja la selección en automático para conservar tu plan. Si
                eliges equipo, se filtran las variantes.
              </p>
              <div className="choices">
                <button
                  aria-pressed={!v.gear}
                  onClick={() => update({ gear: null })}
                >
                  Automático
                </button>
                <button
                  aria-pressed={v.gear?.length === 0}
                  onClick={() => update({ gear: [] })}
                >
                  Peso corporal
                </button>
                {equipment.map((k) => (
                  <button
                    key={k}
                    aria-pressed={!!v.gear?.includes(k)}
                    onClick={() =>
                      update({
                        gear: v.gear?.includes(k)
                          ? v.gear.filter((key: string) => key !== k)
                          : [...(v.gear || []), k],
                      })
                    }
                  >
                    {gearNames[k] ||
                      label(lib.find((e) => gear(e).includes(k))!)}
                  </button>
                ))}
              </div>
              <label className="field">
                Máximo por mancuerna (lb, opcional)
                <input
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={v.maxDumbbellLb || ""}
                  onChange={(ev) =>
                    update({ maxDumbbellLb: Number(ev.target.value) || null })
                  }
                />
              </label>
            </details>
          )}
          <details>
            <summary>Molestias, preferencias y restricciones</summary>
            <label className="check-row">
              <input
                type="checkbox"
                checked={!!v.alarm}
                onChange={(ev) => update({ alarm: ev.target.checked })}
              />
              Dolor de pecho, desmayo o falta de aire inusual con esfuerzo
            </label>
            {v.alarm && (
              <p role="alert">
                Detén el esfuerzo. Busca evaluación médica y, ante una
                emergencia, llama al 911.
              </p>
            )}
            <label className="check-row">
              <input
                type="checkbox"
                checked={!!v.swim}
                onChange={(ev) => update({ swim: ev.target.checked })}
              />
              Tengo acceso a piscina y sé nadar
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={!!v.company}
                onChange={(ev) => update({ company: ev.target.checked })}
              />
              Tengo compañía y cancha para beach tennis
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={!!v.rotate}
                onChange={(ev) => update({ rotate: ev.target.checked })}
              />
              Continuar la secuencia de fuerza aunque cambie de día
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={!!v.variety}
                onChange={(ev) => update({ variety: ev.target.checked })}
              />
              Variar el último accesorio manteniendo los movimientos principales
            </label>
            <label className="field">
              Ejercicios que prefiero evitar
              <select
                value=""
                onChange={(ev) => {
                  if (ev.target.value)
                    update({ avoid: [...(v.avoid || []), ev.target.value] });
                }}
              >
                <option value="">Selecciona uno a la vez</option>
                {lib
                  .filter((e) => !v.avoid?.includes(e.id))
                  .map((e) => (
                    <option value={e.id} key={e.id}>
                      {label(e)}
                    </option>
                  ))}
              </select>
            </label>
            <div className="choices">
              {lib
                .filter((e) => v.avoid?.includes(e.id))
                .map((e) => (
                  <button
                    key={e.id}
                    onClick={() =>
                      update({
                        avoid: v.avoid.filter((id: string) => id !== e.id),
                      })
                    }
                  >
                    {label(e)} ×
                  </button>
                ))}
            </div>
          </details>
          <div className="choices">
            <button onClick={() => setAll(!all)}>
              {all ? "Solo lo pendiente" : "Editar todas"}
            </button>
            <button
              onClick={() => {
                set({ ...p.trainingPrefs });
                setMsg("Se conservó la guía.");
              }}
            >
              Omitir
            </button>
          </div>
          <p>
            Al confirmar se aplican el tiempo, los filtros y el orden a partir
            de la próxima sesión. No se cambian tus registros.
          </p>
          <button
            className="btn primary"
            disabled={!ready}
            onClick={() => {
              try {
                patchProfile(store, {
                  trainingPrefs: { ...v, updated: prDate() },
                });
                setMsg("Preferencias guardadas.");
              } catch {
                setMsg("No se pudo guardar. Revisa el almacenamiento.");
              }
            }}
          >
            Confirmar preferencias
          </button>
          <p role="status">{msg}</p>
        </div>
      </details>
      <details className="review-card">
        <summary>Fuentes y criterios · v{reviewInfo.version}</summary>
        {Object.entries(rules).map(([key, r]) => (
          <article key={key}>
            <p>
              <a href={r.source} rel="noreferrer" target="_blank">
                {r.kind} ↗
              </a>{" "}
              · {r.population}
            </p>
            <p>
              {r.text} {r.limits}
            </p>
          </article>
        ))}
        <small>Revisión · {reviewInfo.date}</small>
      </details>
    </>
  );
}
export function comparable(rows: Row[]) {
  const groups = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const d = r.data;
    if (
      !d.completed ||
      !d.exerciseId ||
      !d.loadBasis ||
      !Number.isFinite(d.enteredWeightLb) ||
      !d.reps ||
      !r.local_date ||
      (machine(d.exerciseId) && !d.equipment)
    )
      continue;
    const key = JSON.stringify([
      d.exerciseId,
      d.equipment,
      d.loadBasis,
      d.barWeightLb,
      d.enteredWeightLb,
      d.bodyweightMode,
    ]);
    const byDay = groups.get(key) || new Map();
    byDay.set(
      r.local_date,
      Math.max(byDay.get(r.local_date) || 0, Number(d.reps)),
    );
    groups.set(key, byDay);
  }
  return [...groups]
    .filter(([, g]) => g.size >= 2)
    .map(([key, g]) => {
      const entries = [...g].sort(([a], [b]) => a.localeCompare(b));
      const [id, device, basis, , load] = JSON.parse(key);
      return {
        id,
        device,
        basis,
        load,
        first: entries.at(-2)![1],
        last: entries.at(-1)![1],
        date: entries.at(-1)![0],
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function propose(answers: string[]) {
  if (answers[1] === "Sí")
    return {
      impact: "Sin saltos",
      reason:
        "Marcaste molestias. Evita el movimiento que duele y revisa tus restricciones. Se excluirán actividades de impacto.",
    };
  if (answers[0] === "Baja" || answers[2] === "Me faltó")
    return {
      minutes: 12,
      reason:
        "Con poco tiempo o energía, prueba un bloque de 12 min con menos series en la próxima sesión.",
    };
  if (answers[3] === "Poco")
    return {
      variety: true,
      reason:
        "Para cambiar el estímulo, prueba otro accesorio compatible conservando los primeros movimientos.",
    };
  return {
    reason:
      "El tiempo y la energía fueron suficientes. Conserva la guía esta semana.",
  };
}
export function Insights({
  store,
  date,
  unit,
}: {
  store: FitStore;
  date: string;
  unit: "lb" | "kg";
}) {
  const [monthly, setMonthly] = useState(false),
    [answers, setAnswers] = useState<string[]>(["", "", "", ""]),
    [show, setShow] = useState(false);
  const start = monday(date),
    p = profile(store),
    goal = targetDays(store).length;
  const groups = Array.from({ length: monthly ? 4 : 7 }, (_, i) => {
    const day = shiftDate(start, monthly ? (i - 3) * 7 : i);
    return {
      day,
      caption: monthly ? day.slice(5).replace("-", "/") : "LMMJVSD"[i],
      count: monthly
        ? weekCount(store, day)
        : store.list("workout_sessions", day).filter(complete).length,
    };
  });
  const max = Math.max(1, ...groups.map((g) => g.count));
  const cutoff = shiftDate(date, -27);
  const measures = store
    .list("body_measurements")
    .filter((r) => r.local_date! >= cutoff && r.local_date! <= date)
    .sort((a, b) => a.local_date!.localeCompare(b.local_date!));
  const delta = (key: string, suffix: string, div = 1) => {
    const values = measures.filter(
      (r) => Number.isFinite(r.data[key]) && r.data[key] > 0,
    );
    const enough =
      values.length >= 2 && values.at(-1)?.local_date !== values[0].local_date;
    return (
      <div>
        <b>
          {enough
            ? ((values.at(-1)!.data[key] - values[0].data[key]) / div).toFixed(
                1,
              ) +
              " " +
              suffix
            : "Sin tendencia"}
        </b>
        <p>{values.length} mediciones</p>
      </div>
    );
  };
  const matches = comparable(
    store.list("workout_sets").filter((r) => r.local_date! <= date),
  );
  const { reason, ...patch } = propose(answers);
  const saved = p.reviews?.[start];
  return (
    <section className="insights">
      <div className="choices">
        <button aria-pressed={!monthly} onClick={() => setMonthly(false)}>
          Semana
        </button>
        <button aria-pressed={monthly} onClick={() => setMonthly(true)}>
          4 semanas
        </button>
      </div>
      <div className="review-card">
        <div className="section-head">
          <h2>Sesiones de fuerza</h2>
          <strong>
            {weekCount(store, date)} de {goal} esta semana
          </strong>
        </div>
        <div className="bars" aria-label="Sesiones completadas">
          {groups.map((g) => (
            <div key={g.day}>
              <span>{g.count}</span>
              <i style={{ height: 6 + (84 * g.count) / max }} />
              <span>{g.caption}</span>
            </div>
          ))}
        </div>
        <details>
          <summary>Ver en texto</summary>
          {groups.map((g) => (
            <p key={g.day}>
              {monthly ? "Semana del " : ""}
              {g.day} · {g.count} sesiones
            </p>
          ))}
        </details>
      </div>
      <section className="review-card">
        <h3>Cambios en 28 días</h3>
        <div className="metrics">
          <div>
            Peso{delta("weightLb", unit, unit === "kg" ? 2.2046226218 : 1)}
          </div>
          <div>Cintura{delta("waistCm", "cm")}</div>
        </div>
        <h3>Repeticiones con la misma carga</h3>
        {!matches.length && (
          <p>
            Datos insuficientes. Registra el mismo ejercicio, equipo y carga en
            dos días distintos.
          </p>
        )}
        {matches.slice(0, 3).map((r, i) => {
          const e = exerciseLibrary(store).find((e) => e.id === r.id);
          return (
            <p key={i}>
              {e ? label(e) : r.id} · {r.device}{" "}
              {(r.load / (unit === "kg" ? 2.2046226218 : 1)).toFixed(1)} {unit}{" "}
              {r.basis === "per_hand"
                ? "por mano"
                : r.basis.includes("side")
                  ? "por lado"
                  : ""}{" "}
              ·{" "}
              <strong>
                {r.first} → {r.last} reps
              </strong>
            </p>
          );
        })}
      </section>
      <details className="review-card">
        <summary>Revisión semanal {saved ? "· Guardada" : ""}</summary>
        {saved && <p>{saved.reason}</p>}
        {["Energía", "¿Hubo molestias?", "Tiempo", "Disfrute"].map(
          (title, i) => (
            <fieldset key={title}>
              <legend>{title}</legend>
              <div className="choices">
                {[
                  ["Baja", "Media", "Alta"],
                  ["No", "Sí"],
                  ["Me faltó", "Suficiente"],
                  ["Poco", "Bien", "Mucho"],
                ][i].map((v) => (
                  <button
                    key={v}
                    aria-pressed={answers[i] === v}
                    onClick={() => {
                      setAnswers(answers.map((a, j) => (j === i ? v : a)));
                      setShow(false);
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </fieldset>
          ),
        )}
        {!show ? (
          <button
            className="btn ghost"
            disabled={answers.some((a) => !a)}
            onClick={() => setShow(true)}
          >
            Ver propuesta
          </button>
        ) : (
          <>
            <p>{reason}</p>
            <button
              className="btn primary"
              onClick={() => {
                patchProfile(store, {
                  reviews: { ...p.reviews, [start]: { answers, reason } },
                  trainingPrefs: { ...p.trainingPrefs, ...patch },
                });
                setShow(false);
              }}
            >
              Confirmar
            </button>
            <button className="text-btn" onClick={() => setShow(false)}>
              Descartar
            </button>
          </>
        )}
      </details>
    </section>
  );
}
