import { useEffect, useState } from "react";
import { Footprints, ChevronDown, RefreshCw } from "lucide-react";
import { supabase, projectUrl } from "../lib/client";
import { type FitStore } from "../lib/store";
import { patchProfile } from "../lib/session";
import { profile } from "../lib/model";
import { prDate, ZONE } from "../lib/time";

type Import = {
  local_date: string;
  steps: number;
  observed_at: string;
  received_at: string;
};
type Status = { paired?: string; days: Import[] };
export const stepsFor = (manual: number | undefined, entry?: Import) =>
  manual ?? entry?.steps;
export function stepStatus(state: Status, message: string, now = Date.now()) {
  if (message) return "Error de conexión";
  if (!state.paired) return "Desconectado";
  const mostRecent = state.days[0];
  if (
    !mostRecent ||
    Date.parse(mostRecent.received_at) < Date.parse(state.paired)
  )
    return "Pendiente de primera importación";
  return now - Date.parse(mostRecent.observed_at) > 86400000
    ? "Desactualizado"
    : "Importación confirmada";
}
export function Steps({
  store,
  date,
  settings = false,
}: {
  store: FitStore;
  date: string;
  settings?: boolean;
}) {
  const key = "ft-steps:" + store.userId,
    p = profile(store);
  const preview = import.meta.env.MODE === "demo";
  const [state, setState] = useState<Status>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") || { days: [] };
    } catch {
      return { days: [] };
    }
  });
  const [draft, setDraft] = useState(""),
    [open, setOpen] = useState(settings),
    [secret, setSecret] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const manual = p.manualSteps?.[date],
    entry = state.days.find((d) => d.local_date === date),
    value = stepsFor(manual, entry);
  async function connect(action: "status" | "pair" | "revoke") {
    if (preview) {
      setMessage("La vista previa solo admite el registro manual.");
      return;
    }
    if (busy) return;
    if (
      action === "pair" &&
      state.paired &&
      !confirm("¿Invalidar la clave anterior? Tendrás que actualizar el Atajo.")
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.functions.invoke(
        "fittrack-steps",
        { body: { action } },
      );
      if (error || !data?.ok) throw Error();
      if (action === "status") {
        const status = { paired: data.paired, days: data.days };
        setState(status);
        localStorage.setItem(key, JSON.stringify(status));
      } else {
        const paired = action === "pair";
        const status = {
          ...state,
          paired: paired ? new Date().toISOString() : undefined,
        };
        setState(status);
        setSecret(data.secret || "");
        localStorage.setItem(key, JSON.stringify(status));
        patchProfile(store, { stepsLinked: paired });
      }
    } catch {
      setMessage(
        "No se pudo confirmar la conexión. Verifica la red y la disponibilidad de la función de pasos. Se conserva el último total.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (preview || (!settings && !p.stepsLinked && !state.paired)) return;
    const check = () => {
      if (navigator.onLine && document.visibilityState === "visible")
        void connect("status");
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [key, p.stepsLinked, settings]);
  useEffect(() => {
    if (!secret) return;
    const id = setTimeout(() => setSecret(""), 180000);
    return () => clearTimeout(id);
  }, [secret]);
  function correct(clear = false) {
    const values = { ...p.manualSteps };
    if (clear) delete values[date];
    else values[date] = Number(draft);
    patchProfile(store, { manualSteps: values });
    setDraft("");
  }
  return (
    <section className="steps push-card">
      <button
        className="connection-head"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setSecret("");
        }}
      >
        <Footprints size={22} />
        <span>
          Pasos{" "}
          <b>{value == null ? "Sin datos" : value.toLocaleString("es-PR")}</b>
        </span>
        <ChevronDown size={18} />
      </button>
      <p>
        {manual != null
          ? "Corrección manual · tiene prioridad"
          : entry
            ? "Pasos importados del iPhone"
            : stepStatus(state, message)}
      </p>
      {!open && (
        <button onClick={() => setOpen(true)}>Importar pasos con Atajos</button>
      )}
      {open && (
        <div className="stack">
          <div>
            <b>{stepStatus(state, message)}</b>
            {state.days[0] && (
              <p>
                Último envío confirmado ·{" "}
                {new Date(state.days[0].received_at).toLocaleString("es-PR", {
                  timeZone: ZONE,
                })}{" "}
                · {state.days[0].local_date}
              </p>
            )}
          </div>
          <label className="field">
            Total manual del {date}
            <input
              value={draft}
              inputMode="numeric"
              placeholder="Pasos"
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <div>
            <button
              disabled={
                date > prDate() ||
                !/^\d+$/.test(draft) ||
                Number(draft) > 200000
              }
              onClick={() => correct()}
            >
              Guardar total
            </button>
            {manual != null && (
              <button onClick={() => correct(true)}>Quitar corrección</button>
            )}
          </div>
          <h3>Importar pasos con Atajos</h3>
          <p>
            El Atajo envía solo la fecha, el total de pasos, la hora de lectura
            y el origen a tu cuenta privada de Supabase. No envía muestras ni
            ubicación. El total reemplaza al anterior del mismo día. Puede
            diferir del consolidado de Salud.
          </p>
          <p>
            La clave permite escribir pasos. Quien vea el Atajo podría copiarla.
            No lo compartas configurado. Desconecta para revocar la clave y
            conservar el historial.
          </p>
          {preview ? (
            <p>
              Conexión de prueba desactivada. El registro manual funciona
              localmente.
            </p>
          ) : (
            <div>
              <button disabled={busy} onClick={() => connect("pair")}>
                {state.paired ? "Rotar clave" : "Generar clave privada"}
              </button>
              {state.paired && (
                <button disabled={busy} onClick={() => connect("revoke")}>
                  Desconectar
                </button>
              )}
              <button disabled={busy} onClick={() => connect("status")}>
                <RefreshCw size={15} /> Comprobar
              </button>
            </div>
          )}
          {message && <p role="alert">{message}</p>}
          {secret && (
            <div>
              <label className="field">
                Copia ahora la clave. Se ocultará en tres minutos.
                <input
                  readOnly
                  autoComplete="off"
                  type="password"
                  value={secret}
                />
              </label>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(secret);
                    setSecret("");
                  } catch {
                    setMessage(
                      "No se pudo copiar. Permite el acceso al portapapeles.",
                    );
                  }
                }}
              >
                Copiar y ocultar
              </button>
            </div>
          )}
          <details>
            <summary>Configurar en el iPhone paso a paso</summary>
            <ol className="directions">
              <li>
                En Atajos, pulsa + y nómbralo «Pasos a FitTrack». Usa la zona
                horaria de Puerto Rico. Crea <b>Fecha actual / Current Date</b>{" "}
                y guarda ese valor como Lectura.
              </li>
              <li>
                Usa <b>Ajustar fecha / Adjust Date</b> para obtener el inicio
                del día de Lectura y, en otra acción, sumar un día para obtener
                Fin. Para conciliar ayer, resta un día a Inicio y usa el inicio
                de hoy como Fin. Conserva Lectura sin cambiar.
              </li>
              <li>
                En <b>Buscar muestras de salud / Find Health Samples</b> elige
                Pasos / Steps, unidad cantidad (count), inicio entre Inicio y
                Fin, sin límite, sin agrupar. Permite leer solo pasos. En Origen
                / Source selecciona únicamente tu iPhone si aparece.
              </li>
              <li>
                En <b>Repetir con cada uno / Repeat with Each</b>, consulta
                Origen y Fecha de inicio con{" "}
                <b>
                  Obtener detalles de muestras de salud / Get Details of Health
                  Samples
                </b>
                . Conserva solo valores de ese iPhone con fecha desde Inicio e
                inferior a Fin. Si no puedes aislar una sola fuente o no hay
                lecturas, usa <b>Detener este atajo / Stop This Shortcut</b>. No
                envíes un cero por error.
              </li>
              <li>
                Extrae Valor / Value, aplica{" "}
                <b>Calcular estadísticas / Calculate Statistics → Suma / Sum</b>{" "}
                y redondea el total a un entero. En{" "}
                <b>Dar formato a fecha / Format Date</b> usa yyyy-MM-dd para
                Inicio e ISO 8601 con zona para Lectura.
              </li>
              <li>
                Agrega <b>URL</b>
                <code>{projectUrl}/functions/v1/fittrack-steps</code>En{" "}
                <b>Obtener contenido de URL / Get Contents of URL</b> elige
                POST, encabezado X-FitTrack-Steps con la clave, Content-Type
                application/json y cuerpo JSON. Usa las variables, con steps de
                tipo Número. Ejemplo ficticio
                <code>
                  {
                    '{"date":"2026-06-10","steps":3210,"observed_at":"2026-06-10T18:00:00-04:00","source":"ios_shortcuts"}'
                  }
                </code>
              </li>
              <li>
                Ejecuta con el teléfono desbloqueado y permite el envío. Usa{" "}
                <b>Mostrar resultado / Show Result</b>. Comprueba «ok» y pulsa
                Comprobar aquí. Compara hoy y ayer con Salud → Explorar →
                Actividad → Pasos. Repite sin sumar dos veces.
              </li>
              <li>
                Opcionalmente crea una automatización personal por hora del día
                para ejecutar el Atajo por la tarde y noche, y conciliar ayer
                por la mañana. Prueba también con pantalla bloqueada. Si Salud
                no permite leer, desbloquea y vuelve a ejecutar. No hay lectura
                continua.
              </li>
            </ol>
          </details>
        </div>
      )}
    </section>
  );
}
