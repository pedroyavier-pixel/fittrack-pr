import { label } from "../lib/exerciseLabel";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  Download,
  Dumbbell,
  Expand,
  Minimize2,
  Trash2,
} from "lucide-react";
import type { Exercise } from "../data/training";
import { cardioActivities, cardioLabel } from "../data/conditioning";
import { library } from "../rig/equipmentList";
import { equipmentUrl, modelUrl, poster, cacheName } from "../rig/assets";
import { anatomy, hiddenRegions, muscleNames } from "../rig/catalog";
import { ModelStage } from "./ModelStage";
import "./Movement.css";
export { poster };
export const clip = (id: string) => (anatomy(id) ? id : undefined);
export { label };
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
  if (!exercises.some((e) => clip(e.id)) || !("caches" in window)) return null;
  async function save(remove = false) {
    setBusy(true);
    try {
      if (remove) {
        await Promise.all([
          caches.delete(cacheName),
          caches.delete("ft-rig-v2"),
          caches.delete("ft-motion-v1"),
        ]);
        setMessage("Se borraron las demostraciones descargadas.");
        return;
      }
      const cache = await caches.open(cacheName);
      // Explicit offline download. Stream one file at a time on mobile.
      for (const url of [modelUrl, ...library.map(equipmentUrl)]) {
        if (await cache.match(url)) continue;
        const response = await fetch(url);
        if (
          !response.ok ||
          (await (await response.clone().blob()).slice(0, 4).text()) !== "glTF"
        )
          throw Error();
        await cache.put(url, response);
      }
      setMessage("Biblioteca 3D lista sin conexión.");
    } catch {
      setMessage(
        "No se pudo guardar la biblioteca. Revisa la conexión y el espacio libre.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="downloads">
      <button type="button" disabled={busy} onClick={() => save()}>
        <Download size={17} />
        {busy ? "Preparando…" : "Descargar biblioteca 3D · 11,2 MB"}
      </button>
      <button
        type="button"
        disabled={busy}
        aria-label="Borrar demostraciones descargadas"
        onClick={() => save(true)}
      >
        <Trash2 size={17} />
      </button>
      <small role="status">{message}</small>
    </div>
  );
}
type Props = { exercise?: Exercise; activity?: string; paused?: boolean };
export function Movement({ exercise: e, activity, paused = false }: Props) {
  const [compact, setCompact] = useState(false),
    [expanded, setExpanded] = useState(!!activity),
    [large, setLarge] = useState(false),
    [slow, setSlow] = useState(false);
  const id = e?.id || activity || "",
    meta = anatomy(id);
  const name = e ? label(e) : cardioLabel(id);
  useEffect(() => {
    if (!large) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setLarge(false);
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [large]);
  if (!meta)
    return e ? (
      <div className="fallback">
        <strong>{name}</strong>
        <p>{e.cues.join(" ")}</p>
      </div>
    ) : null;
  const deep = hiddenRegions(meta);
  const supervision = cardioActivities.find((a) => a.id === id)?.supervision;
  return (
    <section
      className={"motion" + (large ? " cinema" : "") + (compact ? " mini" : "")}
      aria-label="Demostración"
    >
      <ModelStage
        key={id}
        {...{ id, name, paused, large, compact, slow, expanded }}
        enlarge={() => {
          setLarge(!large);
          setExpanded(true);
        }}
      />
      <div className="motion-actions">
        <button
          type="button"
          hidden={large}
          aria-label={
            compact ? "Mostrar demostración" : "Minimizar demostración"
          }
          onClick={() => setCompact(!compact)}
        >
          {compact ? <Expand size={18} /> : <Minimize2 size={18} />}
        </button>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
            setCompact(false);
          }}
        >
          {expanded ? "Cerrar técnica" : "Ver técnica"}{" "}
          <ChevronDown size={15} />
        </button>
        <button
          type="button"
          aria-label={(slow ? "0.5×" : "1×") + " · Cámara lenta"}
          aria-pressed={slow}
          onClick={() => setSlow(!slow)}
        >
          {slow ? "0.5×" : "1×"}
        </button>
      </div>
      {expanded && (
        <div className="tech">
          <h3>{name}</h3>
          <p>
            {meta.equipment}
            {e?.unilateral ? " · Repite del otro lado" : ""}
          </p>
          <p>{meta.detail}</p>
          <div className="rig-legend">
            <p>
              <b>Principales</b> {muscleNames(meta.primary)}
            </p>
            {!!meta.secondary.length && (
              <p>
                <b>Secundarios</b> {muscleNames(meta.secondary)}
              </p>
            )}
            {!!deep.length && (
              <small>
                Sin zona visible propia en el modelo · {muscleNames(deep)}
              </small>
            )}
          </div>
          {e && (
            <>
              <h3>Cómo hacerlo</h3>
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
              </a>{" "}
            </>
          )}
          {supervision && <p>{supervision}</p>}
          {meta.source && (
            <a href={meta.source} target="_blank" rel="noopener noreferrer">
              Referencia muscular ↗
            </a>
          )}
          <small>
            Los colores indican la participación estimada en esta variante. El
            ritmo es ilustrativo. Revisión profesional pendiente.
          </small>
        </div>
      )}
    </section>
  );
}
export function ActivityDemo({ id }: { id: string }) {
  const [show, setShow] = useState(false);
  const info = anatomy(id);
  if (!info?.cardio) return null;
  return (
    <div className="activity-demo">
      <button
        type="button"
        className="text-btn"
        aria-expanded={show}
        onClick={() => setShow(!show)}
      >
        {show ? "Cerrar ejemplo" : "Ver ejemplo 3D"} · {info.equipment}
      </button>
      {show && <Movement activity={id} />}
    </div>
  );
}
