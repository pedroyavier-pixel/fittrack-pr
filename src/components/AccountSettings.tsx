import { useRef, useState, type FormEvent } from "react";
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  LockKeyhole,
  Pencil,
  X,
} from "lucide-react";
import { profile } from "../lib/model";
import { patchProfile } from "../lib/session";
import type { FitStore } from "../lib/store";
import { prDate } from "../lib/time";
import { PasswordForm } from "./PasswordForm";
import "./account.css";

type Panel = "profile" | "password";
type Props = { store: FitStore; email?: string };
export type EditorActions = {
  cancel: () => void;
  saved: (message: string) => void;
};

function Portrait({ photo, name }: { photo?: string; name: string }) {
  return (
    <span className="account-photo" aria-hidden="true">
      {photo?.startsWith("data:image/jpeg;base64,") ? (
        <img alt="" src={photo} />
      ) : (
        (name.trim()[0] || "F").toUpperCase()
      )}
    </span>
  );
}

export function AccountSettings({ store, email }: Props) {
  const { name, avatar } = profile(store);
  const [panel, setPanel] = useState<Panel>();
  const [message, setMessage] = useState("");
  const edit = useRef<HTMLButtonElement>(null);
  const password = useRef<HTMLButtonElement>(null);
  function open(next: Panel) {
    setMessage("");
    setPanel(next);
  }
  function close(text = "") {
    const target = panel === "profile" ? edit : password;
    setMessage(text);
    setPanel(undefined);
    requestAnimationFrame(() => target.current?.focus({ preventScroll: true }));
  }
  const actions = { cancel: () => close(), saved: close };
  return (
    <section className="account-card card" aria-label="Mi cuenta">
      {!panel ? (
        <>
          <div className="account-identity">
            <Portrait name={name || ""} photo={avatar} />
            <div>
              <h2>{name || "Mi perfil"}</h2>
              {email && <p className="muted">{email}</p>}
            </div>
          </div>
          <button
            type="button"
            className="account-action"
            ref={edit}
            onClick={() => open("profile")}
          >
            <Pencil size={18} />
            Editar perfil
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className="account-action"
            ref={password}
            onClick={() => open("password")}
          >
            <LockKeyhole size={18} />
            Cambiar contraseña
            <ChevronRight size={18} />
          </button>
          {message && (
            <div className="account-success" role="status">
              <CheckCircle2 size={18} />
              {message}
            </div>
          )}
        </>
      ) : panel === "profile" ? (
        <ProfileForm store={store} {...actions} />
      ) : (
        <PasswordForm email={email} userId={store.userId} {...actions} />
      )}
    </section>
  );
}

const pounds = 2.2046226218;
const display = (lb: number, kg: boolean) =>
  String(Number((lb / (kg ? pounds : 1)).toFixed(2)));

async function resizePhoto(file: File) {
  if (
    file.size > 10 * 1024 * 1024 ||
    !["image/jpeg", "image/png"].includes(file.type)
  )
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const size = Math.min(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.drawImage(
      bitmap,
      (bitmap.width - size) / 2,
      (bitmap.height - size) / 2,
      size,
      size,
      0,
      0,
      160,
      160,
    );
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

function ProfileForm({
  store,
  saved,
  cancel,
}: { store: FitStore } & EditorActions) {
  const [original] = useState(() => profile(store));
  const [name, setName] = useState<string>(original.name ?? "");
  const [date, setDate] = useState<string>(original.startDate || prDate());
  const [kg, setKg] = useState(original.unit === "kg");
  const [weight, setWeight] = useState(() =>
    original.initialWeightLb == null || original.initialWeightLb === ""
      ? ""
      : display(Number(original.initialWeightLb), kg),
  );
  const [photo, setPhoto] = useState<string | null>(original.avatar || null);
  const [hideEnergy, setHideEnergy] = useState(Boolean(original.hideEnergy));
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const originalLb =
    original.initialWeightLb == null || original.initialWeightLb === ""
      ? null
      : Number(original.initialWeightLb);
  // Un cambio de unidad no debe redondear el valor almacenado si el peso sigue intacto.
  const lb =
    weight === ""
      ? null
      : originalLb !== null && weight === display(originalLb, kg)
        ? originalLb
        : Number(weight) * (kg ? pounds : 1);
  async function choosePhoto(file?: File) {
    if (!file) return;
    setProcessing(true);
    setError("");
    try {
      setPhoto(await resizePhoto(file));
    } catch {
      setError("Elige una imagen JPEG o PNG de hasta 10 MB.");
    } finally {
      setProcessing(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (processing) return;
    if (!name.trim()) return setError("Escribe tu nombre.");
    if (!date || !Number.isFinite(Date.parse(date)))
      return setError("Revisa la fecha de inicio.");
    if (lb !== null && (!Number.isFinite(lb) || lb <= 0))
      return setError("El peso debe ser mayor que cero.");
    try {
      patchProfile(store, {
        name: name.trim(),
        startDate: date,
        unit: kg ? "kg" : "lb",
        initialWeightLb: lb,
        hideEnergy,
        ...(photo !== (original.avatar || null) ? { avatar: photo } : {}),
      });
      saved(
        store.online
          ? "Perfil guardado."
          : "Perfil guardado en este dispositivo. Se sincronizará cuando vuelvas a tener conexión.",
      );
    } catch {
      setError(
        "No se pudo guardar el perfil. Comprueba el espacio disponible.",
      );
    }
  }
  return (
    <form
      aria-label="Editar perfil"
      className="account-editor"
      onSubmit={submit}
    >
      <div className="account-heading">
        <h2>Editar perfil</h2>
        <button type="button" aria-label="Cerrar edición" onClick={cancel}>
          <X size={20} />
        </button>
      </div>
      <div className="account-photo-edit">
        <Portrait name={name} photo={photo || undefined} />
        <input
          type="file"
          ref={photoInput}
          hidden
          accept="image/jpeg,image/png"
          aria-label="Foto del perfil"
          onChange={(e) => {
            void choosePhoto(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          disabled={processing}
          className="btn ghost"
          onClick={() => photoInput.current?.click()}
        >
          <Camera size={17} />
          {processing ? "Preparando…" : photo ? "Cambiar foto" : "Añadir foto"}
        </button>
        {photo && (
          <button
            type="button"
            disabled={processing}
            className="text-btn"
            onClick={() => setPhoto(null)}
          >
            Quitar foto
          </button>
        )}
      </div>
      <label className="field">
        Nombre
        <input
          autoComplete="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="field">
        Inicio del seguimiento
        <input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <div className="grid2">
        <label className="field">
          Unidad de peso
          <select
            value={kg ? "kg" : "lb"}
            onChange={(e) => {
              const next = e.target.value === "kg";
              if (lb !== null) setWeight(display(lb, next));
              setKg(next);
            }}
          >
            <option value="lb">Libras (lb)</option>
            <option value="kg">Kilogramos (kg)</option>
          </select>
        </label>
        <label className="field">
          Peso inicial ({kg ? "kg" : "lb"}, opcional)
          <input
            type="number"
            inputMode="decimal"
            min="0.1"
            step="any"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </label>
      </div>
      <label className="check-row">
        <input
          type="checkbox"
          checked={hideEnergy}
          onChange={(e) => setHideEnergy(e.target.checked)}
        />
        Registrar comidas sin mostrar calorías
      </label>
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      <div className="account-buttons">
        <button type="button" className="btn ghost" onClick={cancel}>
          Cancelar
        </button>
        <button className="btn primary" disabled={processing}>
          Guardar perfil
        </button>
      </div>
    </form>
  );
}
