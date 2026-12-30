import type { FitStore, Row } from "./store";
import {
  complete,
  openSession,
  planOn,
  targetDays,
  updateSession,
  weekCount,
} from "./session";
import { prDate, weekday, shiftDate } from "./time";
import { profile } from "./model";
import { iosRequest, isNativeIOS, nativeWindow } from "./ios";

// Ventana local que se renueva al abrir la app o al cambiar el plan. Puerto Rico es UTC−4.
export function localReminders(store: FitStore, now = Date.now()) {
  const items: { at: number; kind: string }[] = [];
  const p = profile(store);
  if (
    p.guideBlocked ||
    p.trainingPrefs?.alarm ||
    p.reminders?.paused ||
    p.onboardingRequired
  )
    return items;
  const days = targetDays(store);
  const config = { days, first: 17, second: 20, ...p.reminders };
  const today = prDate(new Date(now));
  for (let i = 0; i < 14; i++) {
    const date = shiftDate(today, i);
    function add(hour: number, kind: string) {
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) return;
      const at = Date.parse(
        date + "T" + String(hour).padStart(2, "0") + ":00:00-04:00",
      );
      if (at > now) items.push({ at, kind });
    }
    if (config.weekly && weekday(date) === 0) add(12, "weekly");
    if (i === 0 && openSession(store)) continue;
    if (store.list("workout_sessions", date).some(complete)) continue;
    if (
      planOn(store, date).type === "strength" &&
      config.days?.includes(weekday(date)) &&
      weekCount(store, date) < days.length
    ) {
      add(config.first, "first");
      if (config.second > config.first) add(config.second, "second");
    }
  }
  return items;
}

export function listenToIOS(
  store: FitStore,
  navigate: (kind: string, row?: Row) => void,
) {
  if (!isNativeIOS()) return;
  let disposed = false,
    last = "",
    version = 0,
    lastPlan = "",
    planTimeout: number | undefined;
  const warn = () =>
    window.dispatchEvent(new Event("fittrack-ios-unavailable"));
  function refreshPlan() {
    if (disposed || !store.hydrated) return;
    const items = localReminders(store);
    const signature = JSON.stringify(items);
    if (lastPlan === signature) return;
    lastPlan = signature;
    void iosRequest({ op: "plan", items }).catch(() => {
      lastPlan = "";
    });
  }
  function sync(force = false) {
    if (disposed) return;
    const row = openSession(store);
    if (!row && !store.hydrated) return;
    const p = profile(store);
    const until = Number(row?.data.restUntil);
    const running =
      row &&
      !row.data.pausedAt &&
      !p.guideBlocked &&
      !p.trainingPrefs?.alarm &&
      Number.isSafeInteger(until) &&
      until > 0;
    const signature = running ? row.id + ":" + until : "stop";
    if (!force && last === signature) return;
    last = signature;
    const generation = ++version;
    if (!row || !running) {
      void iosRequest({ op: "stop" }).catch(warn);
      return;
    }
    // Incluso si la hora original ya pasó, iOS puede tener un +15 s pendiente.
    void iosRequest<{ until: number }>({ op: "rest", id: row.id, until })
      .then((result) => {
        if (
          disposed ||
          generation !== version ||
          !Number.isSafeInteger(result?.until) ||
          result.until === until ||
          result.until < 0 ||
          result.until > Date.now() + 3600000
        )
          return;
        const active = openSession(store);
        if (
          active?.id === row.id &&
          !active.data.pausedAt &&
          active.data.restUntil === until
        )
          updateSession(store, row.id, { restUntil: result.until });
      })
      .catch(() => {
        if (!disposed && generation === version) {
          last = "";
          warn();
        }
      });
  }
  const onChange = () => {
    // FitStore emite después de persistir, también al guardar sin conexión.
    sync();
    clearTimeout(planTimeout);
    planTimeout = window.setTimeout(refreshPlan, 450);
  };
  const onResume = () => {
    lastPlan = "";
    sync(true);
    refreshPlan();
  };
  const target = nativeWindow();
  target.fitTrackOpen = (kind) => {
    if (!store.hydrated && !store.list("user_profiles").length) return false;
    navigate(kind, openSession(store));
    return true;
  };
  store.listeners.add(onChange);
  window.addEventListener("fittrack-ios-sync", onResume);
  onResume();
  void iosRequest({ op: "ready" }).catch(() => {});
  return () => {
    disposed = true;
    clearTimeout(planTimeout);
    store.listeners.delete(onChange);
    window.removeEventListener("fittrack-ios-sync", onResume);
    delete target.fitTrackOpen;
  };
}
