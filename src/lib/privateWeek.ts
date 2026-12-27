import { conditioningGuidance } from "../data/conditioning";
import { exercises, type WorkoutDay } from "../data/training";
import { exerciseLibrary, profile, planFor } from "./model";
import { saveTrainingWeek } from "./personalization";
import { available, gear, openSession, patchProfile } from "./session";
import { FitStore } from "./store";
import { mondayOrder } from "./trainingDesign";
import { prDate, shiftDate } from "./time";

type SessionSpec = { focus: string; ids: string[]; circuit: boolean };
export type Proposal = {
  minutes: number;
  reviewDays: number;
  maxDumbbellLb?: number;
  gear: string[];
  sessions: SessionSpec[];
  summary: string;
  hideEnergy: boolean;
};
const validGear = new Set(exercises.flatMap(gear));
const validText = (s: unknown, limit: number) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= limit;
export function parseWeek(raw: string): Proposal {
  const v = JSON.parse(raw);
  const fail = () => {
    throw Error("Verifica el formato y el equipo de la propuesta.");
  };
  if (
    !v ||
    v.version !== 1 ||
    !Number.isInteger(v.minutes) ||
    v.minutes < 10 ||
    v.minutes > 120 ||
    !Number.isInteger(v.reviewDays) ||
    v.reviewDays < 7 ||
    v.reviewDays > 365 ||
    !validText(v.summary, 500) ||
    !Array.isArray(v.gear) ||
    v.gear.length > validGear.size ||
    v.gear.some((g: string) => !validGear.has(g)) ||
    !Array.isArray(v.sessions) ||
    v.sessions.length < 2 ||
    v.sessions.length > 5 ||
    (v.maxDumbbellLb != null &&
      (!Number.isFinite(v.maxDumbbellLb) ||
        v.maxDumbbellLb <= 0 ||
        v.maxDumbbellLb > 3000))
  )
    fail();
  const sessions = v.sessions.map((s: SessionSpec) => {
    if (
      !s ||
      !validText(s.focus, 90) ||
      !Array.isArray(s.ids) ||
      !s.ids.length ||
      s.ids.length > 9 ||
      new Set(s.ids).size !== s.ids.length
    )
      fail();
    for (const id of s.ids) {
      const e = exercises.find((e) => e.id === id);
      if (!e || !available(e, v.gear)) fail();
    }
    return { focus: s.focus, ids: s.ids, circuit: s.circuit === true };
  });
  return {
    minutes: v.minutes,
    reviewDays: v.reviewDays,
    gear: v.gear,
    sessions,
    maxDumbbellLb: v.maxDumbbellLb,
    summary: v.summary,
    hideEnergy: v.hideEnergy === true,
  };
}
export function proposedDays(proposal: Proposal, days: number[]): WorkoutDay[] {
  if (
    days.length !== proposal.sessions.length ||
    new Set(days).size !== days.length ||
    days.some((n) => !Number.isInteger(n) || n < 0 || n > 6)
  )
    throw Error("Revisa los días disponibles.");
  const order = [...days].sort((a, b) => mondayOrder(a) - mondayOrder(b));
  return Array.from({ length: 7 }, (_, day) => {
    const i = order.indexOf(day),
      item = proposal.sessions[i];
    if (!item)
      return {
        day,
        type: "rest",
        title: "Recuperación",
        exerciseIds: [],
        walkMinutes: 0,
        cardio: [],
      };
    const rounds = Math.min(
      4,
      Math.floor((proposal.minutes - 5) / item.ids.length),
    );
    if (item.circuit && rounds < 1)
      throw Error("El circuito no cabe en el tiempo seleccionado.");
    return {
      day,
      type: "strength",
      title: "Cuerpo completo " + "ABCDE"[i],
      focus: item.focus,
      exerciseIds: item.ids,
      walkMinutes: 0,
      cardio: [],
      rationale:
        "Selección de tu propuesta privada. Revisa el equipo, la técnica y el tiempo antes de empezar.",
      conditioning: item.circuit
        ? {
            format: "circuit",
            rounds,
            exerciseIds: item.ids,
            workSeconds: 30,
            restSeconds: 30,
            durationMinutes: rounds * item.ids.length,
            targetReps: 6,
            intensity: "Cómoda y controlada",
            instruction: conditioningGuidance.circuit,
          }
        : undefined,
    };
  });
}
function setWeek(store: FitStore, plans: WorkoutDay[]) {
  const ids = new Set(plans.flatMap((day) => day.exerciseIds));
  saveTrainingWeek(
    store,
    { catalog: exerciseLibrary(store).filter((e) => ids.has(e.id)), plans },
    2,
  );
}
export function confirmWeek(
  store: FitStore,
  proposal: Proposal,
  days: number[],
) {
  const p = profile(store),
    prefs = p.trainingPrefs || {};
  if (
    p.guideBlocked ||
    p.onboardingRequired ||
    prefs.alarm ||
    openSession(store) ||
    p.weekBackup
  )
    throw Error(
      "Revisa tu guía y termina la sesión abierta antes de importar.",
    );
  if (
    proposal.sessions.some((s) => s.ids.some((id) => prefs.avoid?.includes(id)))
  )
    throw Error(
      "La propuesta contiene ejercicios que prefieres evitar. Revisa tus restricciones.",
    );
  const plans = proposedDays(proposal, days);
  const weekBackup = {
    plans: Array.from({ length: 7 }, (_, day) => planFor(store, day)),
    trainingPrefs: p.trainingPrefs || null,
    hideEnergy: p.hideEnergy || false,
    reminders: p.reminders || null,
    moves: p.moves || {},
    frequencyRecommendation: p.frequencyRecommendation || null,
  };
  const today = prDate();
  store.transaction(() => {
    setWeek(store, plans);
    patchProfile(store, {
      weekBackup,
      frequencyRecommendation: null,
      moves: {},
      reminders: p.reminders
        ? { ...p.reminders, days: p.reminders.days?.length === 0 ? [] : days }
        : null,
      hideEnergy: proposal.hideEnergy || !!p.hideEnergy,
      trainingPrefs: {
        ...prefs,
        gear: proposal.gear,
        minutes: proposal.minutes,
        maxDumbbellLb: proposal.maxDumbbellLb ?? prefs.maxDumbbellLb,
        impact: "Sin saltos",
        rotate: true,
        cycleFrom: today,
        reviewOn: shiftDate(today, proposal.reviewDays),
        summary: proposal.summary,
        updated: today,
      },
    });
  });
}
export function restoreWeek(store: FitStore) {
  const p = profile(store);
  if (!p.weekBackup || openSession(store))
    throw Error("Termina la sesión abierta antes de restaurar.");
  const { plans, ...fields } = p.weekBackup;
  const restrictions = p.trainingPrefs || {};
  store.transaction(() => {
    setWeek(store, plans);
    patchProfile(store, {
      ...fields,
      trainingPrefs: {
        ...fields.trainingPrefs,
        alarm: restrictions.alarm,
        avoid: restrictions.avoid,
      },
      weekBackup: null,
    });
  });
}
