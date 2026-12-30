import { isNativeIOS, iosRequest } from "./lib/ios";
import { forgetEmailRequest } from "./lib/iosAuth";
import { listenToIOS } from "./lib/iosWorkout";
import { canUsePlayer, planOn } from "./lib/session";
import { SessionAccess } from "./components/SessionAccess";
import { Steps } from "./components/Steps";
import { PushSettings } from "./components/PushSettings";
import { Today } from "./components/Today";
import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity,
  Bell,
  House,
  Dumbbell,
  Utensils,
  ChartNoAxesCombined,
  Settings as SettingsIcon,
  ArrowUpRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
} from "lucide-react";
import { clearDeviceData } from "./lib/deviceData";
import { supabase } from "./lib/client";
import { disablePush } from "./lib/push";
import { FitStore, useStore, type Row } from "./lib/store";
import { prDate, dateLabel, weekday, shiftDate, ZONE } from "./lib/time";
import { profile, initialize } from "./lib/model";
import Auth from "./components/Auth";
import { Onboarding, GuideInformation } from "./components/Onboarding";
import { Meals, NutritionBars } from "./components/Nutrition";
const LiveSession = lazy(() =>
  import("./components/LiveSession").then((m) => ({ default: m.LiveSession })),
);
const Workout = lazy(() =>
  import("./components/Workout").then((m) => ({ default: m.Workout })),
);
const Progress = lazy(() =>
  import("./components/Progress").then((m) => ({ default: m.Progress })),
);
const History = lazy(() =>
  import("./components/History").then((m) => ({ default: m.History })),
);
const Settings = lazy(() =>
  import("./components/Settings").then((m) => ({ default: m.Settings })),
);
type View =
  | "today"
  | "workout"
  | "meals"
  | "history"
  | "progress"
  | "settings"
  | "notifications";
export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current: string | undefined;
    let initialized = false;
    const update = (next: Session | null) => {
      if (current && current !== next?.user.id) clearDeviceData(current);
      if (isNativeIOS() && (!next || (current && current !== next.user.id)))
        void iosRequest({op:"logout"}).catch(()=>{});
      if (next) forgetEmailRequest();
      current = next?.user.id;
      setSession(next);
    };
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      initialized = true;
      setError("");
      update(next);
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (initialized) return;
      if (error) setError("No se pudo recuperar la sesión. Vuelve a entrar.");
      update(data.session);
    });
    return () => {
      initialized = true;
      data.subscription.unsubscribe();
    };
  }, []);
  if (session === undefined)
    return (
      <div className="loading">
        <Activity size={40} />
        <span>Preparando tu día…</span>
      </div>
    );
  if (!session)
    return (
      <>
        <Auth />
        {error && <p className="notice">{error}</p>}
      </>
    );
  return <FitTrackShell key={session.user.id} userId={session.user.id} email={session.user.email} />;
}
export function FitTrackShell({
  userId,
  email,
  testStore,
}: {
  userId: string;
  email?: string;
  testStore?: FitStore;
}) {
  const store = useMemo(
    () => testStore || new FitStore(userId),
    [userId, testStore],
  );
  useStore(store);
  const [customizing, setCustomizing] = useState(false);
  const [view, setView] = useState<View>(() => {
    const target = window.location.hash.slice(1);
    return (
      [
        "workout",
        "meals",
        "history",
        "progress",
        "settings",
        "notifications",
      ].includes(target)
        ? target
        : "today"
    ) as View;
  });
  const [returnView, setReturnView] = useState<View>("today");
  const [live, setLive] = useState<string>();
  const [duration, setDuration] = useState<{minutes: number; light: boolean}>();
  const [result, setResult] = useState("");
  const [finishedId, setFinishedId] = useState<string>();
  const row = store
    .list("workout_sessions")
    .find((r) => r.id === live);
  function showWorkout(r: Row) {
    if (!canUsePlayer(r)) {
      setSelected(r.local_date);
      changeView("history");
      return;
    }
    setLive(r.id);
    setResult("");
    setNow(new Date());
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const open = (event: MessageEvent) => {
      if (
        live ||
        !["first", "second", "weekly", "walk", "test"].includes(
          event.data?.kind,
        )
      )
        return;
      setSelected(undefined);
      const kind = event.data?.kind;

      changeView(
        kind === "weekly"
          ? "progress"
          : kind === "test"
            ? "notifications"
            : kind === "walk"
              ? "workout"
              : "today",
      );
      if (kind === "second") {
        history.replaceState(null, "", "#short");
        window.dispatchEvent(new Event("fittrack-short"));
      }
    };
    navigator.serviceWorker?.addEventListener("message", open);
    return () => navigator.serviceWorker?.removeEventListener("message", open);
  }, [live, view]);
  const [now, setNow] = useState(new Date());
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState("");
  useEffect(() => store.start(), [store]);
  useEffect(() => listenToIOS(store, (kind, active) => {
    if (active) showWorkout(active);
    else {
      setSelected(undefined);
      setView(kind === "weekly" ? "progress" : "today");
      window.scrollTo(0, 0);
    }
  }), [store]);
  useEffect(() => {
    if (isNativeIOS() && store.hydrated) void iosRequest({op:"ready"}).catch(()=>{});
  }, [store,store.hydrated]);
  useEffect(() => {
    if (store.hydrated) initialize(store);
  }, [store, store.hydrated]);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 1000);
    window.addEventListener("pageshow", tick);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", tick);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const today = prDate(now);
  const date = selected || today;
  const p = profile(store);
  const unit = p.unit === "kg" ? "kg" : "lb";
  const plan = planOn(store, date);
  const demo = import.meta.env.MODE === "demo";
  const nav = [
    { id: "today", name: "Hoy", icon: House },
    { id: "workout", name: "Entrenar", icon: Dumbbell },
    { id: "meals", name: "Comidas", icon: Utensils },
    { id: "progress", name: "Progreso", icon: ChartNoAxesCombined },
  ] as const;
  const inSettings = view === "settings" || view === "notifications";
  function changeView(v: View) {
    if (view !== v) {
      if (v === "notifications") setReturnView(view);
      setResult("");
    }
    setView(v);
    if (window.location.hash) history.replaceState(null, "", "#" + v);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function signOut() {
    if (demo) {
      if (confirm("¿Reiniciar la demostración local?")) {
        localStorage.removeItem(store.key);
        location.reload();
      }
      return;
    }
    if (store.cache.queue.length) {
      setNotice(
        "Hay cambios pendientes. Conéctate y sincroniza antes de cerrar sesión.",
      );
      return;
    }
    try {
      await disablePush(store.userId);
    } catch {
      setNotice(
        "No se pudieron desactivar los avisos. Revisa la conexión antes de cerrar sesión.",
      );
      return;
    }
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      setNotice("No se pudo cerrar sesión. Inténtalo de nuevo.");
      return;
    }
    clearDeviceData(store.userId);
  }
  if (!store.hydrated && !store.list("user_profiles").length)
    return (
      <main className="onboarding-page stack">
        <h1>Preparando tu cuenta…</h1>
        <p>Necesitamos recuperar tu perfil antes de mostrar tu guía.</p>
        {store.error && <p className="notice">{store.error}</p>}
        <button className="btn" onClick={() => void store.sync()}>
          Reintentar conexión
        </button>
      </main>
    );
  const needsOnboarding =
    store.hydrated && p.onboardingRequired && !p.personalization;
  if (customizing || needsOnboarding)
    return (
      <Onboarding
        store={store}
        reviewSaved={
          !needsOnboarding &&
          p.personalization?.version === 2 &&
          p.guideDesignVersion !== 3 &&
          !p.guideBlocked
        }
        onDone={() => {
          setCustomizing(false);
          changeView("today");
        }}
        onCancel={needsOnboarding ? undefined : () => setCustomizing(false)}
        onSignOut={() => void signOut()}
      />
    );
  if (row && !p.guideBlocked && !p.trainingPrefs?.alarm)
    return (
      <Suspense fallback={<div className="loading">Abriendo sesión…</div>}>
        <LiveSession
          key={row.id}
          row={row}
          store={store}
          now={now.getTime()}
          unit={unit}
          back={() => {
            setLive(undefined);
            window.scrollTo(0, 0);
          }}
          finish={(count) => {
            setFinishedId(row.id);
            setSelected(row.local_date === today ? undefined : row.local_date);
            setLive(undefined);
            changeView("today");
            setResult(
              count
                ? count +
                    (row.data.plan?.conditioning
                      ? count === 1
                        ? " vuelta registrada"
                        : " vueltas registradas"
                      : count === 1
                        ? " serie registrada"
                        : " series registradas") +
                    "."
                : "Bloque parcial guardado.",
            );
          }}
        />
      </Suspense>
    );
  const deck = view === "today" || view === "workout";
  return (
    <div
      className={
        "app-shell view-" + view + (p.hideEnergy ? " hide-energy" : "")
      }
    >
      <aside className="sidebar">
        <a
          href="#today"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            changeView("today");
          }}
        >
          <span className="brand-icon">
            <Activity size={23} />
          </span>
          <span>
            FITTRACK <b>PR</b>
          </span>
        </a>
        <span className="sidebar-caption">TU ESPACIO PERSONAL</span>
        <nav>
          {nav.map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              onClick={() => changeView(id)}
              className={view === id ? "active" : ""}
            >
              <Icon size={20} />
              <span>{name}</span>
              {view === id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={inSettings ? "active" : ""}
            onClick={() => changeView("settings")}
          >
            <SettingsIcon size={18} />
            Ajustes
          </button>
          <button onClick={signOut}>
            <LogOut size={18} />
            {demo ? "Reiniciar demo" : "Cerrar sesión"}
          </button>
          <span>HORA DE PUERTO RICO · UTC−4</span>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <span className="mobile-brand">
            <Activity size={23} /> FITTRACK <b>PR</b>
          </span>
          <span className="desktop-breadcrumb">
            MI ESPACIO <ChevronRight size={13} />{" "}
            {view === "notifications"
              ? "Notificaciones"
              : view === "settings"
                ? "Ajustes"
                : view === "history"
                  ? "Historial"
                  : nav.find((n) => n.id === view)?.name}
          </span>
          <div className="topbar-right">
            <button
              className={`sync-status ${store.error ? "sync-error" : ""}`}
              onClick={() => void store.sync()}
              title={store.error || "Sincronizar ahora"}
            >
              {!store.online ? (
                <CloudOff size={15} />
              ) : store.syncing ? (
                <RefreshCw size={15} className="spin" />
              ) : (
                <Cloud size={15} />
              )}
              <span>
                {demo
                  ? "Demo local"
                  : !store.online
                    ? "Sin conexión"
                    : store.syncing
                      ? "Sincronizando"
                      : store.cache.queue.length
                        ? `${store.cache.queue.length} pendientes`
                        : store.error
                          ? "Reintentar guardado"
                          : "Sincronizado"}
              </span>
            </button>
            <button
              className="notification-link"
              aria-label="Abrir notificaciones"
              title="Notificaciones"
              aria-current={view === "notifications" ? "page" : undefined}
              onClick={() => changeView("notifications")}
            >
              <Bell size={21} />
            </button>
            <button
              className="avatar"
              aria-label="Abrir ajustes de perfil"
              onClick={() => changeView("settings")}
            >
              {p.avatar?.startsWith?.("data:image/jpeg;base64,") ? (
                <img src={p.avatar} alt="" />
              ) : (
                (p.name || "P").slice(0, 1).toUpperCase()
              )}
            </button>
          </div>
        </header>
        {!p.guideBlocked && !p.trainingPrefs?.alarm && (
          <SessionAccess store={store} date={date} now={now.getTime()} open={showWorkout} />
        )}
        <main className="content">
          <Suspense
            fallback={<div className="empty">Cargando tu espacio…</div>}
          >
            {store.error && (
              <div className="notice" role="status">
                {store.error}. Los cambios pendientes se conservan en este
                dispositivo.{" "}
                <button onClick={() => void store.sync()}>Reintentar</button>
              </div>
            )}
            {notice && (
              <div className="notice" role="status">
                {notice}
                <button onClick={() => setNotice("")}>Cerrar</button>
              </div>
            )}
            {!store.hydrated && (
              <div className="notice">
                {store.online
                  ? "Cargando tus datos guardados…"
                  : "Modo sin conexión: puedes registrar con los datos ya guardados en este dispositivo."}
              </div>
            )}
            {!deck && !inSettings && (
              <div className="section-head page-title">
                <h1>
                  {view === "history"
                    ? "Historial"
                    : view === "progress"
                      ? "Progreso"
                      : "Comidas"}
                </h1>
                {view !== "history" && (
                  <button onClick={() => changeView("history")}>
                    Historial <ArrowUpRight size={16} />
                  </button>
                )}
              </div>
            )}
            {!deck && !inSettings && (
              <div className="date-strip">
                <div className="week-days">
                  {Array.from({ length: 7 }, (_, i) => {
                    const monday = shiftDate(date, -((weekday(date) + 6) % 7));
                    const d = shiftDate(monday, i);
                    const done = store
                      .list("workout_sessions", d)
                      .some((s) => s.data.endedAt);
                    return (
                      <button
                        key={d}
                        className={
                          (date === d ? "selected " : "") +
                          (d === today ? "is-today" : "")
                        }
                        onClick={() => setSelected(d === today ? undefined : d)}
                      >
                        <span>{["L", "M", "M", "J", "V", "S", "D"][i]}</span>
                        <strong>{Number(d.slice(-2))}</strong>
                        <i className={done ? "day-done" : ""} />
                      </button>
                    );
                  })}
                </div>
                <div className="date-picker">
                  <button
                    className="icon-btn"
                    aria-label="Día anterior"
                    onClick={() => setSelected(shiftDate(date, -1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <input
                    aria-label="Seleccionar fecha del registro"
                    type="date"
                    value={date}
                    onChange={(e) => {
                      if (e.target.value)
                        setSelected(
                          e.target.value === today ? undefined : e.target.value,
                        );
                    }}
                  />
                  <button
                    className="icon-btn"
                    aria-label="Día siguiente"
                    onClick={() => setSelected(shiftDate(date, 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                  {selected && (
                    <button
                      className="text-btn"
                      onClick={() => setSelected(undefined)}
                    >
                      Hoy
                    </button>
                  )}
                </div>
              </div>
            )}
            {result &&
              store
                .list("workout_sessions", date)
                .some((r) => r.id === finishedId) && (
                <div className="notice session-result" role="status">
                  {result}
                  <button
                    onClick={() => {
                      setResult("");
                      changeView("progress");
                    }}
                  >
                    Progreso
                  </button>
                  <button onClick={() => setResult("")}>Cerrar</button>
                </div>
              )}
            {deck && (
              <Today
                key={date + view}
                store={store}
                today={today}
                date={date}
                training={view === "workout"}
                customize={() => setCustomizing(true)}
                go={changeView}
                select={(v) => setSelected(v === today ? undefined : v)}
                run={showWorkout}
                onDuration={setDuration}
              >
                {view === "today" && (
                  <Steps key={date} store={store} date={date} />
                )}
              </Today>
            )}
            {view === "workout" &&
              !p.guideBlocked &&
              !p.trainingPrefs?.alarm && (
                <div className="more-training">
                  <details open={plan.type !== "strength"}>
                    <summary>Calendario, registro detallado y cardio</summary>
                    <Workout key={date} store={store} date={date} unit={unit} duration={duration} />
                  </details>
                  <button
                    className="text-btn"
                    onClick={() => changeView("history")}
                  >
                    Abrir historial
                  </button>
                </div>
              )}
            {view === "meals" && (
              <div className="stack">
                <NutritionBars store={store} date={date} compact />
                <Meals store={store} date={date} />
              </div>
            )}
            {view === "history" && (
              <History
                openWorkout={p.guideBlocked || p.trainingPrefs?.alarm ? undefined : showWorkout}
                store={store}
                date={date}
                onDate={(d) => setSelected(d === today ? undefined : d)}
              />
            )}
            {view === "progress" && (
              <Progress store={store} date={date} unit={unit} />
            )}
            {view === "notifications" && (
              <div className="notification-page">
                <div className="section-title">
                  <h1>Notificaciones</h1>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => changeView(returnView)}
                  >
                    <ChevronLeft size={18} /> Volver
                  </button>
                </div>
                <PushSettings store={store} />
              </div>
            )}
            {view === "settings" && (
              <>
                <Settings
                  store={store}
                  email={email}
                  onClose={() => changeView("today")}
                  onPersonalize={() => setCustomizing(true)}
                  onNotifications={() => changeView("notifications")}
                />
                <div className="card mobile-signout">
                  <button className="btn ghost" onClick={signOut}>
                    <LogOut size={18} />
                    {demo ? "Reiniciar demo" : "Cerrar sesión"}
                  </button>
                </div>
              </>
            )}
            <p className="muted small fineprint">
              FitTrack es una guía educativa y un registro personal. No
              sustituye a un entrenador, nutricionista ni profesional de salud.
              Los resultados varían.
            </p>
          </Suspense>
        </main>
        <footer className="desktop-footer">
          <span>FITTRACK PR</span>
          <span>Tu progreso empieza con lo que haces hoy.</span>
          <span>America/Puerto_Rico</span>
        </footer>
      </div>
      <nav className="bottom-nav" aria-label="Principal">
        {[
          ...nav,
          { id: "settings", name: "Ajustes", icon: SettingsIcon } as const,
        ].map(({ id, name, icon: Icon }) => {
          const active = id === "settings" ? inSettings : view === id;
          return (
            <button
              key={id}
              aria-label={name}
              aria-current={active ? "page" : undefined}
              onClick={() => changeView(id)}
              className={active ? "active" : ""}
            >
              <Icon size={21} />
              <span>{name}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
