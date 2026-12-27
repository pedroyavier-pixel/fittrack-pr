import type { Exercise, WorkoutDay } from "../data/training";
import { exerciseVariants } from "../data/exerciseVariants";
import { exerciseLibrary, planFor, profile } from "./model";
import { FitStore, seedId, type Row } from "./store";
import { weekday, shiftDate } from "./time";

export const monday = (date: string) =>
  shiftDate(date, -((weekday(date) + 6) % 7));
export const complete = (r: Row) =>
  Boolean(
    (r.data.finishedAt || r.data.endedAt) &&
    r.data.strengthComplete !== false &&
    (r.data.externalStrength ||
      r.data.plan?.type === "strength" ||
      (!r.data.plan?.type && r.data.exercises?.length)),
  );
export const openSession = (s: FitStore) =>
  s
    .list("workout_sessions")
    .filter((r) => !r.data.endedAt && !r.data.finishedAt && r.data.startedAt)
    .sort((a, b) => b.data.startedAt.localeCompare(a.data.startedAt))[0] as
    Row | undefined;
export const weekCount = (s: FitStore, date: string) =>
  s
    .list("workout_sessions")
    .filter(
      (r) =>
        complete(r) &&
        r.local_date! >= monday(date) &&
        r.local_date! < shiftDate(monday(date), 7),
    ).length;
export function patchProfile(
  store: FitStore,
  changes: Record<string, unknown>,
) {
  const p = store.list("user_profiles")[0];
  store.save(
    "user_profiles",
    { ...profile(store), ...changes },
    { id: p?.id || seedId(store.userId, "profile") },
  );
}
export function planOn(s: FitStore, date: string): WorkoutDay {
  const p = profile(s);
  const day = p.moves?.[date] ?? weekday(date);
  return planFor(s, day);
}
export function moveDay(s: FitStore, from: string, to: string) {
  if (from === to) return;
  if (
    [from, to].some((d) =>
      s.list("workout_sessions", d).some((r) => complete(r) || !r.data.endedAt),
    )
  )
    throw Error("Elige dos fechas sin sesiones registradas.");
  const moves = profile(s).moves || {};
  patchProfile(s, {
    moves: {
      ...moves,
      [from]: moves[to] ?? weekday(to),
      [to]: moves[from] ?? weekday(from),
    },
  });
}
export const targetDays = (s: FitStore) =>
  [1, 2, 3, 4, 5, 6, 0].filter((d) => planFor(s, d).type === "strength");
export const machine = (id: string) =>
  /smith|machine|cable|seated-leg|lying-leg|leg-press|leg-extension|pulldown|hack-squat|rope-triceps|pallof|seated-calf/.test(
    id,
  );
export function gear(e: Exercise): string[] {
  if (e.equipment) return e.equipment;
  if (e.bodyweight)
    return e.id === "chair-squat"
      ? ["chair"]
      : e.id === "wall-push-up"
        ? ["wall"]
        : ["bodyweight"];
  if (/cable|rope-triceps|pulldown|pallof|overhead-triceps/.test(e.id))
    return ["cable"];
  if (machine(e.id) || e.id === "standing-calf-raises") return [e.id];
  if (/bench-press|romanian-deadlift|hip-thrust/.test(e.id))
    return e.id === "romanian-deadlift" ? ["barbell"] : ["barbell", "bench"];
  return /incline|chest-supported|bulgarian|dumbbell-row/.test(e.id)
    ? ["dumbbell", "bench"]
    : ["dumbbell"];
}
export function available(e: Exercise, items?: string[]) {
  return (
    !items || gear(e).every((k) => k === "bodyweight" || items.includes(k))
  );
}
export const gearNames: Record<string, string> = {
  chair: "Silla",
  wall: "Pared",
  smith: "Smith",
  cable: "Polea",
  dumbbell: "Mancuernas",
  bench: "Banco",
  barbell: "Barra y discos",
  bodyweight: "Peso corporal",
  "weight-plate": "Disco",
  "dual-cable": "Polea doble",
  "stable-support": "Apoyo fijo",
  "exercise-ball": "Pelota",
  "ez-bar": "Barra EZ",
  "leg-press-machine": "Prensa",
  "reverse-fly-machine": "Aperturas posteriores",
  "leg-extension-machine": "Extensiones",
  "assisted-pull-up-machine": "Dominada asistida",
};
export const optionsFor = (e: Exercise, lib: Exercise[], items?: string[]) => {
  const ids = [
    ...(exerciseVariants[e.id] || []),
    ...(["hack-squat", "leg-press", "chair-squat", "goblet-squat"].includes(
      e.id,
    )
      ? ["smith-squat"]
      : []),
  ];
  return ids
    .map((id) => lib.find((x) => x.id === id))
    .filter((x): x is Exercise => !!x && available(x, items));
};
export type Prepared = {
  plan: WorkoutDay;
  exercises: Exercise[];
  seconds: number;
  warmup: number;
  rest: number;
  omitted: string[];
  returning: boolean;
};
export function prepare(
  store: FitStore,
  day: WorkoutDay,
  minutes: number,
  returning = false,
): Prepared {
  const p = profile(store),
    lib = exerciseLibrary(store),
    items = p.trainingPrefs?.gear;
  const ids = day.conditioning?.exerciseIds || day.exerciseIds;
  const selected: Exercise[] = [],
    omitted: string[] = [];
  for (const id of ids) {
    const e = lib.find((x) => x.id === id);
    if (!e) continue;
    const choices = [e, ...optionsFor(e, lib, items)];
    const pick = choices.find(
      (a) => available(a, items) && !selected.some((x) => x.id === a.id),
    );
    if (pick) selected.push({ ...pick });
    if (!pick || pick.id !== e.id) omitted.push(e.name);
  }
  // Estimates, not tempo instructions. Each station includes set-up and changeover.
  const budget = Math.floor(minutes * 60),
    warmup = minutes >= 40 ? 300 : 180,
    rest = 90;
  const plan = { ...day },
    block = day.conditioning;
  let seconds = warmup;
  const result: Exercise[] = [];
  if (block && selected.length) {
    const step =
      block.format === "emom" ? 60 : block.workSeconds + block.restSeconds;
    const stations = selected.slice(0, Math.floor((budget - warmup) / step));
    const rounds = Math.min(
      returning ? 1 : block.rounds,
      Math.floor((budget - warmup) / (step * stations.length)),
    );
    if (stations.length && rounds > 0) {
      result.push(...stations);
      const duration = rounds * step * stations.length;
      plan.conditioning = {
        ...block,
        exerciseIds: stations.map((e) => e.id),
        rounds,
        durationMinutes: duration / 60,
      };
      seconds += duration;
    }
  } else {
    for (const e of selected) {
      const first = 45 + (e.unilateral ? 90 : 45);
      if (seconds + first > budget) {
        omitted.push(e.name);
        continue;
      }
      seconds += first;
      result.push({ ...e, sets: 1 });
    }
    for (
      let count = 2;
      count <= Math.max(1, ...selected.map((e) => e.sets));
      count++
    ) {
      for (const e of result) {
        const duration = rest + (e.unilateral ? 90 : 45);
        if (
          count <=
            Math.min(
              returning ? 2 : Infinity,
              selected.find((x) => x.id === e.id)!.sets,
            ) &&
          seconds + duration <= budget
        ) {
          e.sets = count;
          seconds += duration;
        }
      }
    }
  }
  plan.exerciseIds = result.map((e) => e.id);
  plan.cardio = (day.cardio || []).filter((c) => {
    if (seconds + c.minutes * 60 > budget) return false;
    seconds += c.minutes * 60;
    return true;
  });
  plan.sessionPhases = [
    { kind: "warmup", label: "Activación y práctica", minutes: warmup / 60 },
    {
      kind: block ? "conditioning" : "strength",
      label: "Trabajo y pausas",
      minutes:
        (seconds -
          warmup -
          plan.cardio.reduce((n, c) => n + c.minutes * 60, 0)) /
        60,
    },
    ...plan.cardio.map((c) => ({
      kind: "cardio" as const,
      label: c.kind,
      minutes: c.minutes,
    })),
  ];
  return { plan, exercises: result, seconds, warmup, rest, omitted, returning };
}
export function launch(store: FitStore, date: string, work: Prepared) {
  const active = openSession(store);
  if (active) return active;
  if (
    profile(store).guideBlocked ||
    profile(store).trainingPrefs?.alarm ||
    !work.exercises.length ||
    work.plan.type !== "strength"
  )
    throw Error("Revisa tu guía y el equipo disponible antes de entrenar.");
  const stamp = new Date().toISOString();
  return store.save(
    "workout_sessions",
    {
      title: work.plan.title,
      plan: work.plan,
      exercises: work.exercises,
      startedAt: stamp,
      endedAt: null,
      finishedAt: null,
      skipped: [],
      notes: "",
      restSeconds: work.rest,
      plannedSeconds: work.seconds,
      returning: work.returning,
      ...(work.plan.conditioning
        ? {
            conditioningState: {
              startedAt: stamp,
              resumedAt: stamp,
              status: "running",
              accumulatedSeconds: 0,
              prescription: work.plan.conditioning,
            },
          }
        : {}),
    },
    { local_date: date },
  );
}
export function updateSession(
  store: FitStore,
  id: string,
  change: Record<string, unknown>,
) {
  const row = store.list("workout_sessions").find((r) => r.id === id);
  if (!row || row.data.endedAt || row.data.finishedAt)
    throw Error("Esta sesión ya se cerró.");
  return store.save(
    "workout_sessions",
    { ...row.data, ...change },
    { id, local_date: row.local_date },
  );
}
export function lastSets(store: FitStore, session: Row, e: Exercise) {
  return store
    .list("workout_sets")
    .filter(
      (r) =>
        r.session_id !== session.id &&
        r.local_date! <= session.local_date! &&
        r.data.exerciseId === e.id &&
        r.data.completed,
    )
    .sort(
      (a, b) =>
        b.local_date!.localeCompare(a.local_date!) ||
        String(b.data.completedAt || b.created_at).localeCompare(
          String(a.data.completedAt || a.created_at),
        ),
    );
}
export function progression(
  e: Exercise,
  last: Row[],
  basis: string,
  device: string,
  returning: boolean,
) {
  const ref = last[0]?.data;
  if (
    returning ||
    e.bodyweight ||
    !ref ||
    basis !== ref.loadBasis ||
    device !== (ref.equipment || "") ||
    (machine(e.id) && !device.trim())
  )
    return;
  const sets = last.filter((r) => r.session_id === last[0].session_id);
  if (
    !last[0].session_id ||
    sets.length < e.sets ||
    !sets.every(
      ({ data: d }) =>
        d.techniqueGood === true &&
        d.rir != null &&
        d.rir >= 2 &&
        d.reps >= e.maxReps &&
        d.loadBasis === basis &&
        (d.equipment || "") === device &&
        d.enteredWeightLb === ref.enteredWeightLb &&
        d.barWeightLb === ref.barWeightLb,
    )
  )
    return;
  if (
    !Number.isFinite(ref.enteredWeightLb) ||
    ref.enteredWeightLb <= 0 ||
    e.stepLb <= 0 ||
    e.stepLb > ref.enteredWeightLb * 0.1
  )
    return;
  return ref.enteredWeightLb + e.stepLb;
}
