import { useId, useState } from "react";
import { ArrowUpRight, ChartNoAxesColumn } from "lucide-react";
import { comparable, progressWeeks } from "../lib/homeProgress";
import { exerciseLibrary, profile } from "../lib/model";
import { label } from "./Movement";
import type { FitStore } from "../lib/store";
import { shiftDate, ZONE } from "../lib/time";
import "./HomeProgress.css";

const metrics = {
  sessions: "Fuerza",
  sets: "Series",
  minutes: "Cardio y movilidad",
};
type Metric = keyof typeof metrics;
const formatter = new Intl.DateTimeFormat("es-PR", {
  day: "numeric",
  month: "short",
  timeZone: ZONE,
});
const shortDate = (s: string) =>
  formatter.format(new Date(s + "T12:00:00-04:00")).replace(".", "");
const count = (v: number) =>
  v > 0 && v < 0.1
    ? "<0,1"
    : v.toLocaleString("es-PR", { maximumFractionDigits: 1 });
function unit(k: Metric, v: number) {
  if (k === "minutes") return "min";
  if (k === "sets") return v === 1 ? "serie" : "series";
  return v === 1 ? "sesión" : "sesiones";
}
type Props = {
  store: FitStore;
  date: string;
  target: number;
  open: () => void;
};
export function HomeProgress({ store, date, target, open }: Props) {
  const storage = "fittrack:home:" + store.userId;
  const [metric, setMetric] = useState<Metric>(() => {
    try {
      const key = localStorage.getItem(storage);
      if (key && Object.hasOwn(metrics, key)) return key as Metric;
    } catch {
      /* Safari puede restringir preferencias de almacenamiento. */
    }
    return "sessions";
  });
  const [weeks, setWeeks] = useState(4);
  const [focus, setFocus] = useState<number>();
  const data = progressWeeks(store, date, weeks);
  const i = focus ?? weeks - 1,
    point = data[i],
    value = point[metric];
  const max = Math.max(
    1,
    ...data.map((d) => d[metric]),
    metric === "sessions" ? target : 0,
  );
  const thisWeek = i === weeks - 1;
  const caption =
    shortDate(point.start) +
    " – " +
    shortDate(thisWeek ? date : shiftDate(point.start, 6));
  const total = data.reduce((acc, w) => acc + w[metric], 0);
  const remaining = target - value;
  return (
    <section className="home-stats" aria-label="Resumen personalizado">
      <div className="progress-heading">
        <h2>Tu progreso</h2>
        <button onClick={open}>
          Ver detalle <ArrowUpRight size={16} />
        </button>
      </div>
      <div className="progress-panel">
        <div className="stat-tabs">
          {(Object.keys(metrics) as Metric[]).map((k) => (
            <button
              key={k}
              aria-pressed={metric === k}
              onClick={() => {
                setMetric(k);
                setFocus(undefined);
                try {
                  localStorage.setItem(storage, k);
                } catch {
                  /* Preferencia solo en memoria. */
                }
              }}
            >
              {metrics[k]}
            </button>
          ))}
        </div>
        <div className="trend-content">
          <div className="trend-reading" aria-live="polite">
            <span>{caption}</span>
            <div>
              <strong>{count(value)}</strong> {unit(metric, value)}
            </div>
            <small>
              {metric === "sessions" && thisWeek && target > 0
                ? remaining > 0
                  ? "Meta semanal · " + target
                  : "Meta de " + target + " cumplida"
                : count(total) +
                  " " +
                  unit(metric, total) +
                  " en " +
                  weeks +
                  " sem."}
            </small>
          </div>
          <div
            className="intro-bars"
            role="group"
            aria-label={metrics[metric] + " por semana"}
          >
            {data.map((d, j) => (
              <button
                key={d.start}
                aria-label={
                  "Semana del " +
                  shortDate(d.start) +
                  ", " +
                  count(d[metric]) +
                  " " +
                  unit(metric, d[metric])
                }
                aria-pressed={j === i}
                onClick={() => setFocus(j === i ? undefined : j)}
              >
                <span className="bar-rail">
                  <i style={{ height: (100 * d[metric]) / max + "%" }} />
                </span>
                <span>{Number(d.start.slice(-2))}</span>
              </button>
            ))}
          </div>
        </div>
        {!store.online && weeks === 8 && (
          <small className="trend-note">
            Sin conexión, el historial disponible puede limitarse a 30 días.
          </small>
        )}
        <div className="trend-footer">
          <span>
            <ChartNoAxesColumn size={15} />{" "}
            {total ? "Inicio de semana" : "Sin registros en este período"}
          </span>
          {[4, 8].map((n) => (
            <button
              key={n}
              aria-pressed={weeks === n}
              onClick={() => {
                setFocus(undefined);
                setWeeks(n);
              }}
            >
              {n} sem.
            </button>
          ))}
        </div>
      </div>
      <StrengthTrend store={store} date={date} />
    </section>
  );
}

// Compare completed sets only when load, equipment, assistance and the bar
// convention match. Keep the whole history out of persistent preferences.
function StrengthTrend({ store, date }: { store: FitStore; date: string }) {
  const [selected, select] = useState(0);
  const paint = useId().replaceAll(":", "");
  const history = comparable(
    store.list("workout_sets").filter((r) => r.local_date! <= date),
  );
  const all = exerciseLibrary(store);
  const choices = history
    .flatMap((item) => {
      const exercise = all.find((e) => e.id === item.id);
      return exercise ? [{ ...item, title: label(exercise) }] : [];
    })
    .slice(0, 16);
  if (!choices.length) return null;
  const current = choices[selected] ?? choices[0];
  const unit = profile(store).unit === "kg" ? "kg" : "lb";
  const load = (n: number) =>
    count(n / (unit === "kg" ? 2.2046226218 : 1)) + " " + unit;
  function weightText(c: typeof current) {
    const qualifier =
      c.mode === "assisted"
        ? "de asistencia"
        : c.mode === "additional"
          ? "extra"
          : c.basis === "per_hand"
            ? "por mano"
            : c.basis === "bar_sides" || c.basis === "per_side"
              ? "por lado"
              : "";
    return [
      c.load === 0 && c.mode === "additional"
        ? "Peso corporal"
        : load(c.load) + " " + qualifier,
      c.bar != null ? "barra de " + load(c.bar) : "",
      c.device,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const samples = current.entries.slice(-10);
  const first = samples[0],
    last = samples.at(-1)!;
  const values = samples.map(([, r]) => r);
  const min = Math.min(...values),
    max = Math.max(...values);
  const days = Date.parse(last[0]) - Date.parse(first[0]);
  const coords = samples.map(([d, r]) => [
    3 + (124 * (Date.parse(d) - Date.parse(first[0]))) / days,
    max === min ? 22 : 38 - (30 * (r - min)) / (max - min),
  ]);
  const line = coords.map(([x, y]) => x + "," + y).join(" ");
  return (
    <section className="best-set" aria-label="Evolución de repeticiones">
      <label>
        Mejor serie por día
        <select
          value={choices.indexOf(current)}
          onChange={(event) => select(Number(event.target.value))}
          aria-label="Ejercicio y carga para la gráfica"
        >
          {choices.map((c, i) => (
            <option key={i} value={i}>
              {c.title} · {weightText(c)}
            </option>
          ))}
        </select>
      </label>
      <div>
        <div>
          <strong>
            {first[1]} → {last[1]}
          </strong>{" "}
          reps
          <small>
            {shortDate(first[0])} – {shortDate(last[0])}
          </small>
        </div>
        <svg
          viewBox="0 0 130 48"
          role="img"
          aria-label={samples
            .map(([d, n]) => shortDate(d) + ", " + n + " reps")
            .join(". ")}
        >
          <defs>
            <linearGradient id={paint} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#74baff" stopOpacity=".35" />
              <stop offset="1" stopColor="#74baff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon
            points={"3,48 " + line + " 127,48"}
            fill={"url(#" + paint + ")"}
          />
          <polyline
            points={line}
            fill="none"
            stroke="#78bbff"
            strokeWidth="2.15"
            strokeLinejoin="round"
          />
          {coords.map(([x, y], j) => (
            <circle key={j} cx={x} cy={y} r="2.55" fill="#b7daff">
              <title>
                {shortDate(samples[j][0])} · {values[j]} reps
              </title>
            </circle>
          ))}
        </svg>
      </div>
    </section>
  );
}
