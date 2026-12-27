import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Play, Search, X } from "lucide-react";
import { type Exercise } from "../data/training";
import { available, gear, gearNames, optionsFor } from "../lib/session";
import { clip, label, Movement, Thumb } from "./Movement";
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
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
    [onlyVideo, filter] = useState(false),
    [own, setOwn] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const allowed = (e: Exercise) => available(e, tools) && !avoid.includes(e.id);
  const matches = items.filter(
    (e) =>
      (!onlyVideo || clip(e.id)) &&
      (!own || allowed(e)) &&
      normalize(
        [
          e.name,
          label(e),
          e.muscles,
          ...gear(e).map((g) => gearNames[g] || g),
        ].join(" "),
      ).includes(normalize(query.trim())),
  );
  const pick = (e?: Exercise) => {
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
        {selected && (
          <button aria-label="Volver a la biblioteca" onClick={() => pick()}>
            <ArrowLeft size={21} />
          </button>
        )}
        <h2>{selected ? label(selected) : "Biblioteca"}</h2>
        <button aria-label="Cerrar biblioteca" onClick={onClose}>
          <X size={22} />
        </button>
      </header>
      {selected ? (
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
              placeholder="Ejercicio, músculo o equipo"
              value={query}
              onChange={(event) => search(event.target.value)}
            />
          </label>
          <div className="choices">
            <button aria-pressed={onlyVideo} onClick={() => filter(!onlyVideo)}>
              <Play size={14} /> Con video
            </button>
            <button aria-pressed={own} onClick={() => setOwn(!own)}>
              Mi equipo
            </button>
          </div>
          <p role="status">
            {matches.length} {matches.length === 1 ? "ejercicio" : "ejercicios"}{" "}
            · {matches.filter((e) => clip(e.id)).length} con movimiento
          </p>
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
