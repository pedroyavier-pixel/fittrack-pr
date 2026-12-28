import { useEffect, useRef, useState } from "react";
import {
  Expand,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { poster } from "../rig/assets";
import type { openStudio, View } from "../rig/studio";
import { anatomy } from "../rig/catalog";

const views = {
  guide: "Guía",
  front: "Frente",
  back: "Espalda",
  side: "Perfil",
} as const;
type Player = Awaited<ReturnType<typeof openStudio>>;
type Props = {
  id: string;
  name: string;
  paused: boolean;
  large: boolean;
  compact: boolean;
  slow: boolean;
  expanded: boolean;
  enlarge: () => void;
};
export function ModelStage({
  id,
  name,
  paused,
  large,
  compact,
  slow,
  expanded,
  enlarge,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    seek = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>("guide"),
    [zoom, setZoom] = useState(false),
    [colors, setColors] = useState(true);
  const [hold, setHold] = useState(
    () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  const [status, setStatus] = useState<"loading" | "ready" | "static">(
      "loading",
    ),
    [attempt, setAttempt] = useState(0);
  const state = useRef({
    elapsed: 0,
    duration: 4,
    angle: 0,
    view,
    zoom,
    colors,
    slow,
    stopped: hold || paused || compact,
  });
  const invalidate = useRef<() => void>(() => {});
  const drag = useRef<{ x: number; angle: number } | undefined>(undefined);
  const playing = !paused && !compact && !hold;
  useEffect(() => {
    const c = canvas.current!;
    let renderer: Player | undefined,
      raf = 0,
      last = 0,
      loaded = false,
      seen = false,
      painted: boolean | undefined;
    const abort = new AbortController(),
      s = state.current;
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    };
    function fail() {
      if (abort.signal.aborted) return;
      stop();
      setStatus("static");
      renderer?.dispose();
      renderer = undefined;
    }
    function tick(now: number) {
      raf = 0;
      if (
        !renderer ||
        !loaded ||
        abort.signal.aborted ||
        document.hidden ||
        !seen
      )
        return;
      if (!s.stopped) {
        if (last && now - last < 32) {
          raf = requestAnimationFrame(tick);
          return;
        }
        if (last)
          s.elapsed =
            (s.elapsed + Math.min(90, now - last) * (s.slow ? 0.0005 : 0.001)) %
            s.duration;
        last = now;
      }
      try {
        if (s.colors !== painted) {
          const m = anatomy(id)!;
          renderer.body.paint(
            s.colors ? m : { primary: [], secondary: [] },
            m.side,
          );
          painted = s.colors;
        }
        renderer.draw(
          Math.min(s.elapsed, s.duration - 0.00001),
          s.view,
          c.clientWidth,
          c.clientHeight,
          s.zoom ? 1.41 : 1,
          s.angle,
        );
        if (seek.current) seek.current.value = String(s.elapsed / s.duration);
        if (!s.stopped) raf = requestAnimationFrame(tick);
      } catch {
        fail();
      }
    }
    const refresh = () => {
      stop();
      if (seen && !document.hidden && renderer)
        raf = requestAnimationFrame(tick);
    };
    invalidate.current = refresh;
    const resize = new ResizeObserver(refresh);
    resize.observe(c);
    const visible = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      refresh();
    });
    visible.observe(c);
    c.addEventListener("webglcontextlost", fail);
    document.addEventListener("visibilitychange", refresh);
    async function load() {
      const { openStudio } = await import("../rig/studio");
      if (abort.signal.aborted) return;
      renderer = await openStudio(c, abort.signal);
      if (abort.signal.aborted) {
        renderer.dispose();
        return;
      }
      const duration = await renderer.select(id);
      if (abort.signal.aborted) return;
      loaded = true;
      s.duration = duration;
      s.elapsed = s.stopped ? s.duration * 0.31 : 0;
      painted = true;
      setStatus("ready");
      refresh();
    }
    void load().catch(fail);
    return () => {
      abort.abort();
      stop();
      resize.disconnect();
      visible.disconnect();
      document.removeEventListener("visibilitychange", refresh);
      c.removeEventListener("webglcontextlost", fail);
      renderer?.dispose();
    };
  }, [id, attempt]);
  useEffect(() => {
    Object.assign(state.current, {
      view,
      zoom,
      colors,
      slow,
      stopped: !playing,
    });
    invalidate.current();
  }, [view, zoom, colors, slow, playing, expanded, large]);
  const ready = status === "ready";
  return (
    <>
      <div className="screen rig-stage">
        {!ready && <img src={poster(id)} alt={name} className="still" />}
        <canvas
          key={attempt}
          ref={canvas}
          role="img"
          aria-label={name + " · " + views[view]}
          data-ready={ready}
          onPointerDown={(ev) => {
            drag.current = { x: ev.clientX, angle: state.current.angle };
            ev.currentTarget.setPointerCapture(ev.pointerId);
          }}
          onPointerMove={(ev) => {
            if (!drag.current) return;
            state.current.angle =
              drag.current.angle - (ev.clientX - drag.current.x) * 0.66;
            invalidate.current();
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
          }}
        />
        {ready ? (
          <>
            <button
              type="button"
              className="glass play"
              disabled={paused}
              aria-label={
                playing ? "Pausar demostración" : "Reproducir demostración"
              }
              onClick={() => setHold(!hold)}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button
              type="button"
              className="glass zoom"
              aria-label={zoom ? "Alejar modelo" : "Acercar modelo"}
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? <ZoomOut /> : <ZoomIn />}
            </button>
            <button
              type="button"
              className="colors"
              aria-pressed={colors}
              onClick={() => setColors(!colors)}
            >
              <i /> Músculos
            </button>
          </>
        ) : (
          <span className="load-label" role="status">
            {status === "loading" ? "Cargando 3D…" : "Vista estática"}
          </span>
        )}
        <button
          type="button"
          className="glass enlarge"
          aria-label={
            large ? "Salir de pantalla completa" : "Pantalla completa"
          }
          onClick={enlarge}
        >
          {large ? <X /> : <Expand />}
        </button>
      </div>
      {ready && !compact && (
        <>
          <div
            className="view-switch"
            role="group"
            aria-label="Ángulo de cámara"
          >
            {(Object.keys(views) as View[]).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={view === k}
                onClick={() => {
                  state.current.angle = 0;
                  setView(k);
                  invalidate.current();
                }}
              >
                {views[k]}
              </button>
            ))}
          </div>
          {expanded && (
            <div className="seek">
              <button
                type="button"
                aria-label="Repetir demostración"
                onClick={() => {
                  state.current.elapsed = 0;
                  setHold(false);
                  invalidate.current();
                }}
              >
                <RotateCcw size={17} />
              </button>
              <input
                ref={seek}
                type="range"
                min="0"
                max="1"
                step=".001"
                defaultValue="0"
                aria-label="Posición de la demostración"
                onChange={(e) => {
                  setHold(true);
                  state.current.elapsed =
                    Number(e.target.value) * state.current.duration;
                  invalidate.current();
                }}
              />
            </div>
          )}
        </>
      )}
      {status === "static" && !compact && (
        <div className="rig-fallback">
          Puedes consultar la técnica con la ilustración.{" "}
          <button
            type="button"
            onClick={() => {
              setStatus("loading");
              setAttempt(attempt + 1);
            }}
          >
            Reintentar 3D
          </button>
        </div>
      )}
    </>
  );
}
