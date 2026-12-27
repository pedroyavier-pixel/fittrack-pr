import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  Dumbbell,
  Expand,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { Exercise } from "../data/training";
import clips from "../data/motion.json";
import { gear, gearNames } from "../lib/session";

const inventory: Record<string, { bytes: number; video: string | number }> =
  clips;
const mediaBase = import.meta.env.BASE_URL + "motion/";
const cacheName = "ft-motion-v1";
export const clip = (id: string) =>
  inventory[id] ? mediaBase + id + ".mp4" : undefined;
export const poster = (id: string) =>
  inventory[id] ? mediaBase + id + ".jpg" : undefined;
const names: Record<string, string> = {
  "incline-dumbbell-press": "Press inclinado con mancuernas",
  "seated-cable-row": "Remo sentado en polea",
  "hack-squat": "Sentadilla hack",
  "bench-press": "Press de banca con barra",
  "lat-pulldown": "Jalón al pecho",
  "lateral-raises": "Elevaciones laterales",
  "rope-triceps-pushdown": "Extensión de tríceps con cuerda",
  "dumbbell-biceps-curl": "Curl con mancuernas",
  "romanian-deadlift": "Peso muerto rumano con barra",
  "bulgarian-split-squat": "Sentadilla búlgara",
  "seated-leg-curl": "Curl femoral sentado",
  "standing-calf-raises": "Elevación de talones de pie",
  "cable-crunch": "Crunch en polea",
  "incline-bench-press": "Press inclinado con barra",
  "chest-supported-row": "Remo con pecho apoyado",
  "push-ups": "Flexiones",
  "neutral-grip-lat-pulldown": "Jalón con agarre neutro",
  "machine-shoulder-press": "Press de hombros en máquina",
  "rear-delt-fly": "Apertura posterior",
  "overhead-triceps-extension": "Extensión de tríceps sobre la cabeza",
  "hammer-curl": "Curl martillo",
  "leg-press": "Prensa de piernas",
  "hip-thrust": "Empuje de cadera",
  "lying-leg-curl": "Curl femoral acostado",
  "leg-extension": "Extensión de rodillas",
  "seated-calf-raises": "Elevación de talones sentado",
  "pallof-press": "Press Pallof",
};
export const label = (e: Exercise) => names[e.id] || e.name;
export function Thumb({ e }: { e: Exercise }) {
  return poster(e.id) ? (
    <img loading="lazy" src={poster(e.id)} alt="" />
  ) : (
    <Dumbbell size={20} />
  );
}
export function OfflineClips({ exercises }: { exercises: Exercise[] }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const ids = Array.from(new Set(exercises.map((e) => e.id).filter(clip)));
  if (!ids.length || !("caches" in window)) return null;
  async function cache(remove = false) {
    setBusy(true);
    try {
      if (remove) {
        await caches.delete(cacheName);
        setMessage("Se borraron los videos descargados.");
        return;
      }
      const cache = await caches.open(cacheName);
      for (const id of ids) {
        for (const src of [clip(id)!, poster(id)!]) {
          if (await cache.match(src)) continue;
          const r = await fetch(src, { cache: "reload" });
          if (
            !r.ok ||
            r.status !== 200 ||
            !/(video|image)\//.test(r.headers.get("Content-Type") || "")
          )
            throw Error();
          await cache.put(src, r);
        }
      }
      setMessage("Rutina descargada en este dispositivo.");
    } catch {
      setMessage(
        "Descarga incompleta. Comprueba la conexión y el espacio libre.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="downloads">
      <button disabled={busy} onClick={() => cache()}>
        <Download size={17} />
        {busy
          ? "Preparando…"
          : "Descargar " +
            ids.length +
            " videos · " +
            (ids.reduce((n, id) => n + inventory[id].bytes, 0) / 1e6).toFixed(
              1,
            ) +
            " MB"}
      </button>
      <button
        disabled={busy}
        aria-label="Borrar todos los videos descargados"
        onClick={() => cache(true)}
      >
        <Trash2 size={17} />
      </button>
      <small role="status">{message}</small>
    </div>
  );
}
export function Movement({
  exercise: e,
  paused = false,
}: {
  exercise: Exercise;
  paused?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [compact, setCompact] = useState(false),
    [expanded, setExpanded] = useState(false),
    [large, setLarge] = useState(false);
  const [failed, setFailed] = useState(false),
    [playing, setPlaying] = useState(false),
    [slow, setSlow] = useState(false),
    [time, setTime] = useState(0);
  const [manual, setManual] = useState(
    () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  const src = clip(e.id),
    enabled = src && !failed;
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let active = true;
    const apply = () => {
      if (manual || paused || compact || document.hidden) el.pause();
      else {
        el.muted = true;
        void el.play().catch(() => {
          if (active) setPlaying(false);
        });
      }
    };
    apply();
    document.addEventListener("visibilitychange", apply);
    return () => {
      active = false;
      el.pause();
      document.removeEventListener("visibilitychange", apply);
    };
  }, [manual, compact, paused, src, failed]);
  useEffect(() => {
    if (!large) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLarge(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [large]);
  function toggle() {
    const el = video.current;
    if (!el) return;
    if (el.paused) {
      setManual(false);
      void el.play().catch(() => setPlaying(false));
    } else {
      setManual(true);
      el.pause();
    }
  }
  return (
    <section
      className={"motion" + (large ? " cinema" : "") + (compact ? " mini" : "")}
      aria-label="Demostración"
    >
      {enabled ? (
        <>
          {typeof inventory[e.id].video === "string" && (
            <span className="illustration">
              {inventory[e.id].video === "cc0"
                ? "Ilustración con IA"
                : inventory[e.id].video === "cdc"
                  ? "Ilustración CDC"
                  : "Detalle de brazos"}{" "}
              · En revisión
            </span>
          )}
          <div className="screen">
            <video
              ref={video}
              src={src}
              poster={poster(e.id)}
              muted
              playsInline
              loop
              preload="metadata"
              aria-label={label(e) + ". " + e.cues.join(" ")}
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => {
                setFailed(true);
                setLarge(false);
                setCompact(false);
                setPlaying(false);
              }}
              onTimeUpdate={(ev) =>
                setTime(
                  ev.currentTarget.currentTime /
                    (ev.currentTarget.duration || 1),
                )
              }
            />
            <button
              className="glass play"
              aria-label={playing ? "Pausar video" : "Reproducir video"}
              disabled={paused}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button
              className="glass enlarge"
              aria-label={
                large ? "Salir de pantalla completa" : "Pantalla completa"
              }
              onClick={() => {
                setLarge(!large);
                setExpanded(true);
              }}
            >
              {large ? <X /> : <Expand />}
            </button>
          </div>
          <div className="motion-actions">
            <button
              aria-label={
                compact ? "Mostrar demostración" : "Minimizar demostración"
              }
              hidden={large}
              onClick={() => setCompact(!compact)}
            >
              {compact ? <Expand size={18} /> : <Minimize2 size={18} />}
            </button>
            <button
              onClick={() => {
                setExpanded(!expanded);
                setCompact(false);
              }}
              aria-expanded={expanded}
            >
              {expanded ? "Cerrar técnica" : "Ver técnica"}{" "}
              <ChevronDown size={15} />
            </button>
            <button
              aria-label={
                (slow ? "0.5×" : "1×") + " · Cambiar velocidad del video"
              }
              onClick={() => {
                if (video.current) video.current.playbackRate = slow ? 1 : 0.5;
                setSlow(!slow);
              }}
            >
              {slow ? "0.5×" : "1×"}
            </button>
          </div>
        </>
      ) : (
        <div className="fallback">
          <strong>
            {src ? "Video no disponible" : "Demostración pendiente"}
          </strong>
          <p>{e.cues.join(" ")}</p>
          <button onClick={() => setExpanded(!expanded)}>Ver técnica</button>
          {src && <button onClick={() => setFailed(false)}>Reintentar</button>}
        </div>
      )}
      {expanded && (
        <div className="tech">
          {enabled && (
            <div className="seek">
              <button
                aria-label="Repetir video"
                onClick={() => {
                  if (video.current) {
                    video.current.currentTime = 0;
                    if (!paused && video.current.paused) toggle();
                  }
                }}
              >
                <RotateCcw size={18} />
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step=".005"
                value={time}
                aria-label="Posición del video"
                onChange={(ev) => {
                  const t = +ev.target.value;
                  if (video.current && isFinite(video.current.duration)) {
                    video.current.currentTime = t * video.current.duration;
                    setTime(t);
                  }
                }}
              />
            </div>
          )}
          <h3>Cómo hacerlo</h3>
          <p>{e.muscles}</p>
          <p>
            {gear(e)
              .map((k) => gearNames[k] || k)
              .join(" · ")}{" "}
            {e.unilateral && " · Repite del otro lado"}
          </p>
          <ol>
            {e.cues.map((cue, i) => (
              <li key={cue}>
                <strong>{i ? "Movimiento" : "Preparación"}</strong> · {cue}
              </li>
            ))}
          </ol>
          <strong>Evita</strong>
          <ul>
            {e.mistakes.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <a
            href={e.referenceUrl || e.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Fuente técnica ↗
          </a>
          {src && (
            <small>
              El video muestra el recorrido. La velocidad de reproducción no
              indica el ritmo de la serie. Revisión profesional pendiente.{" "}
              {inventory[e.id].video === "cdc" ? (
                <a
                  href={
                    "https://commons.wikimedia.org/wiki/File:" +
                    (e.id === "chair-squat" ? "Squat" : "Wallpushup") +
                    "-CDC_strength_training_for_older_adults.gif"
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  CDC · dominio público en EE. UU.
                </a>
              ) : inventory[e.id].video === "colossus" ? (
                <>
                  <a
                    href="https://commons.wikimedia.org/wiki/File:Video_of_EZ_Bar_Curl_and_Straight_Bar_Curl.webm"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Colossus Fitness
                  </a>
                  {" · "}
                  <a
                    href="https://creativecommons.org/licenses/by/3.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 3.0
                  </a>{" "}
                  · extracto sin audio.
                </>
              ) : inventory[e.id].video === "cc0" ? (
                <a
                  href="https://github.com/namnq/workout-free-videos/tree/40ec65fc6587397f1b026e14319780ff7424eb58"
                  target="_blank"
                  rel="noreferrer"
                >
                  namnq · CC0 · ilustración sintética
                </a>
              ) : (
                <>
                  <a
                    href={
                      "https://wger.de/api/v2/video/" +
                      inventory[e.id].video +
                      "/"
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Goulart · wger
                  </a>{" "}
                  ·{" "}
                  <a
                    href="https://creativecommons.org/licenses/by-sa/4.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY-SA 4.0
                  </a>{" "}
                  · extracto comprimido sin audio.
                </>
              )}
            </small>
          )}
        </div>
      )}
    </section>
  );
}
