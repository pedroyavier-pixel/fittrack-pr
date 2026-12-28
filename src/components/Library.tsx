import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Play, Search, X } from "lucide-react";
import { spanishNames } from "../lib/exerciseLabel";
import { type Exercise } from "../data/training";
import { available, gear, gearNames, optionsFor } from "../lib/session";
import { cardioActivities, cardioLabel } from "../data/conditioning";
import { anatomy, muscleNames } from "../rig/catalog";
import { clip, label, Movement, Thumb, poster } from "./Movement";
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[-\s]+/g, " ")
    .replace(/\bdumbell/g, "dumbbell");
type Props = {
  items: Exercise[];
  initial?: Exercise;
  tools?: string[];
  avoid?: string[];
  onClose: () => void;
};
export function Library({ items, initial, tools, avoid = [], onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, choose] = useState(initial),
    [query, search] = useState(""),
    [showCardio, filter] = useState(false),
    [own, setOwn] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const allowed = (e: Exercise) => available(e, tools) && !avoid.includes(e.id);
  const matches = items.filter(
    (e) =>
      !showCardio &&
      (!own || allowed(e)) &&
      normalize(
        [
          spanishNames[e.id],
          label(e),
          e.muscles,
          anatomy(e.id)?.equipment,
          muscleNames([
            ...(anatomy(e.id)?.primary || []),
            ...(anatomy(e.id)?.secondary || []),
          ]),
          ...gear(e).map((g) => gearNames[g] || g),
        ].join(" "),
      ).includes(normalize(query.trim())),
  );
  const [activity, setActivity] = useState<string>();
  const activities = showCardio
    ? [...cardioActivities.map((a) => a.id), "mobility"].filter((id) => {
        const m = anatomy(id)!;
        return normalize(
          [
            cardioLabel(id),
            spanishNames[id],
            m.equipment,
            muscleNames([...m.primary, ...m.secondary]),
          ].join(" "),
        ).includes(normalize(query));
      })
    : [];
  const pick = (e?: Exercise) => {
    setActivity(undefined);
    choose(e);
    if (dialog.current) dialog.current.scrollTop = 0;
  };
  const other = selected
    ? optionsFor(selected, items, tools).filter(allowed)
    : [];
  return (
    <dialog
      className="library"
      ref={dialog}
      aria-label="Biblioteca de ejercicios"
      onCancel={(ev) => {
        ev.preventDefault();
        if (!dialog.current?.querySelector(".cinema")) onClose();
      }}
    >
      <header>
        {(selected || activity) && (
          <button aria-label="Volver a la biblioteca" onClick={() => pick()}>
            <ArrowLeft size={21} />
          </button>
        )}
        <h2>
          {selected
            ? label(selected)
            : activity
              ? cardioLabel(activity)
              : "Biblioteca"}
        </h2>
        <button aria-label="Cerrar biblioteca" onClick={onClose}>
          <X size={22} />
        </button>
      </header>
      {activity ? (
        <Movement key={activity} activity={activity} />
      ) : selected ? (
        <>
          <Movement key={selected.id} exercise={selected} />
          <p>{selected.muscles}</p>
          {!allowed(selected) && <p>Fuera de tus preferencias actuales.</p>}
          {!!other.length && (
            <>
              <h3>Alternativas</h3>
              {other.map((e) => (
                <button
                  key={e.id}
                  className="line-item"
                  onClick={() => pick(e)}
                >
                  <span className="thumb">
                    <Thumb e={e} />
                  </span>
                  <strong>{label(e)}</strong>
                  <ChevronRight size={16} />
                </button>
              ))}
            </>
          )}
        </>
      ) : (
        <>
          <label className="search">
            <Search size={20} />
            <input
              type="search"
              aria-label="Buscar ejercicios"
              placeholder="Busca en español o inglés"
              value={query}
              onChange={(event) => search(event.target.value)}
            />
          </label>
          <div className="choices">
            <button
              aria-pressed={!showCardio}
              onClick={() => {
                filter(false);
                search("");
              }}
            >
              Fuerza
            </button>
            <button
              aria-pressed={showCardio}
              onClick={() => {
                filter(true);
                search("");
              }}
            >
              <Play size={14} /> Cardio y movilidad
            </button>
            <button
              hidden={showCardio}
              aria-pressed={own}
              onClick={() => setOwn(!own)}
            >
              Mi equipo
            </button>
          </div>
          <p role="status">
            {matches.length + activities.length} demostraciones 3D
          </p>
          {activities.map((id) => (
            <button
              className="line-item"
              key={id}
              onClick={() => {
                setActivity(id);
                if (dialog.current) dialog.current.scrollTop = 0;
              }}
            >
              <span className="thumb">
                <img src={poster(id)} alt="" loading="lazy" />
              </span>
              <span>
                <strong>{cardioLabel(id)}</strong>
                <small>{anatomy(id)?.equipment}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {matches.map((e) => (
            <button className="line-item" key={e.id} onClick={() => pick(e)}>
              <span className="thumb">
                <Thumb e={e} />
              </span>
              <span>
                <strong>{label(e)}</strong>
                <small>
                  {clip(e.id) ? e.muscles : "Demostración pendiente"}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </>
      )}
    </dialog>
  );
}
