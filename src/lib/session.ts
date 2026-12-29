import { additionalSetSeconds, firstSetSeconds, targetSets } from "./volume";
import { cardioActivities, cardioLabel } from "../data/conditioning";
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
export const isOngoing = (row: Row) =>
  !!row.data.startedAt && !row.data.endedAt && !row.data.finishedAt;
export const openSession = (s: FitStore) =>
  s
    .list("workout_sessions")
    .filter(isOngoing)
    .sort((a, b) => b.data.startedAt.localeCompare(a.data.startedAt))[0] as
    Row | undefined;

/** Las sesiones externas y antiguas sin ejercicios se editan en Historial. */
export function canUsePlayer(row: Row) {
  const { exercises, startedAt, externalStrength, plan } = row.data;
  return (
    !externalStrength &&
    Number.isFinite(Date.parse(startedAt)) &&
    Array.isArray(exercises) &&
    exercises.length > 0 &&
    exercises.every((e) => e?.id && typeof e.name === "string") &&
    (!plan?.type || plan.type === "strength")
  );
}

export function elapsedSeconds(row: Row, now = Date.now()) {
  const d = row.data;
  const end = Date.parse(d.finishedAt || d.endedAt);
  if (Number.isFinite(end) && Number.isFinite(d.elapsedSeconds))
    return Math.max(0, Math.floor(d.elapsedSeconds));
  const stop = d.pausedAt || (Number.isFinite(end) ? end : now);
  return (
    Math.max(
      0,
      Math.floor((stop - Date.parse(d.startedAt) - (d.pausedMs || 0)) / 1000),
    ) || 0
  );
}

export function restRemaining(row: Row, now = Date.now()) {
  if (!isOngoing(row)) return 0;
  return Math.max(
    0,
    Math.ceil(((row.data.restUntil || 0) - (row.data.pausedAt || now)) / 1000),
  );
}

/** Reabrir conserva la fila, la fecha original y sus series. El intervalo
 * entre cierre y reapertura no cuenta como entrenamiento ni como descanso. */
export function reopenWorkout(store: FitStore, id: string, now = Date.now()) {
  const row = store.list("workout_sessions").find((s) => s.id === id);
  const p = profile(store);
  if (!row || !canUsePlayer(row) || p.guideBlocked || p.trainingPrefs?.alarm)
    throw Error("No se puede reanudar este entrenamiento.");
  if (isOngoing(row)) return row;
  if (openSession(store))
    throw Error("Termina la sesión en curso antes de reanudar otra.");
  const elapsed = elapsedSeconds(row, now);
  const block = row.data.conditioningState;
  return store.save(
    "workout_sessions",
    {
      ...row.data,
      finishedAt: null,
      endedAt: null,
      strengthComplete: false,
      pausedAt: null,
      restUntil: null,
      elapsedSeconds: null,
      pausedMs: Math.max(
        0,
        now - Date.parse(row.data.startedAt) - elapsed * 1000,
      ),
      ...(block
        ? {
            conditioningState: {
              ...block,
              status: "running",
              resumedAt: new Date(now).toISOString(),
              accumulatedSeconds: elapsed,
              minutesDraft: "",
              completedAt: null,
            },
          }
        : {}),
    },
    { id, local_date: row.local_date },
  );
}

export function workoutChildren(store: FitStore, id: string) {
  // Older imports kept the relationship in the JSON payload.
  const linked = (row: Row) => (row.session_id || row.data.sessionId) === id;
  return {
    sets: store.list("workout_sets").filter(linked),
    cardio: store.list("cardio_logs").filter(linked),
  };
}

export function removeWorkout(store: FitStore, id: string) {
  const session = store.list("workout_sessions").find((row) => row.id === id);
  if (!session || session.user_id !== store.userId)
    throw Error("No se encontró este entrenamiento.");
  const { sets, cardio } = workoutChildren(store, id);
  store.transaction(() => {
    for (const row of sets) store.remove("workout_sets", row);
    for (const row of cardio) store.remove("cardio_logs", row);
    store.remove("workout_sessions", session);
  });
}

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
  const prefs = p.trainingPrefs || {};
  let plan = planFor(s, day);
  if (prefs.rotate && plan.type === "strength") {
    const cycle = targetDays(s);
    const last = s
      .list("workout_sessions")
      .filter(
        (r) =>
          complete(r) &&
          r.local_date! < date &&
          (!prefs.cycleFrom || r.local_date! >= prefs.cycleFrom) &&
          cycle.includes(r.data.plan?.day),
      )
      .sort((a, b) => b.local_date!.localeCompare(a.local_date!))[0];
    if (last)
      plan = planFor(
        s,
        cycle[(cycle.indexOf(last.data.plan.day) + 1) % cycle.length],
      );
  }
  const low =
    prefs.impact === "Sin saltos" ||
    p.personalization?.impactTolerance === "low";
  const cardio = plan.cardio?.filter(
    (c) =>
      (!low ||
        cardioActivities.find((a) => a.id === c.kind)?.impact === "low") &&
      (c.kind !== "swim" || prefs.swim) &&
      (c.kind !== "beach_tennis" || prefs.company),
  );
  if (prefs.alarm || p.guideBlocked)
    return {
      day,
      type: "rest",
      title: "Sin recomendación",
      exerciseIds: [],
      walkMinutes: 0,
    };
  return {
    ...plan,
    cardio,
    ...(low ? { rope: undefined } : {}),
    ...(prefs.priority === "Movilidad" ? { mobilityMinutes: 5 } : {}),
  };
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
  profile(s).guideBlocked || profile(s).trainingPrefs?.alarm
    ? []
    : [1, 2, 3, 4, 5, 6, 0].filter((d) => planFor(s, d).type === "strength");
export const machine = (id: string) =>
  /smith|machine|cable|seated-leg|standing-calf|lying-leg|leg-press|leg-extension|pulldown|hack-squat|rope-triceps|pallof|seated-calf/.test(
    id,
  );
export function gear(e: Exercise): string[] {
  if (e.id === "leg-press") return ["leg-press-machine"];
  if (e.id === "machine-reverse-fly") return ["reverse-fly-machine"];
  if (e.id === "leg-extension") return ["leg-extension-machine"];
  if (e.id === "bulgarian-split-squat") return ["bench"];
  if (e.id === "rear-delt-fly") return ["bench", "dumbbell"];
  if (e.id === "dumbbell-row") return ["dumbbell", "stable-support"];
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
export function sessionGear(s: FitStore): string[] | undefined {
  const p = profile(s),
    prefs = p.trainingPrefs || {};
  if (Array.isArray(prefs.gear)) return prefs.gear;
  if (["Parque", "Cancha", "Piscina"].includes(prefs.place)) return [];
  const equipment = p.personalization?.equipment;
  if (
    prefs.place === "Casa" ||
    (!prefs.place && ["bodyweight", "dumbbells"].includes(equipment))
  ) {
    return [
      "chair",
      "wall",
      "stable-support",
      ...(equipment === "dumbbells" ? ["dumbbell"] : []),
    ];
  }
}
export function available(e: Exercise, items?: string[]) {
  return (
    !items ||
    gear(e).every(
      (k) =>
        k === "bodyweight" ||
        items.includes(k) ||
        (k === "stable-support" && items.includes("bench")),
    )
  );
}
export const gearNames: Record<string, string> = {
  chair: "Silla",
  mat: "Colchoneta",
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
  "machine-shoulder-press": "Máquina de hombros",
  "hack-squat": "Máquina hack",
  "seated-leg-curl": "Curl femoral sentado",
  "lying-leg-curl": "Curl femoral acostado",
  "seated-calf-raises": "Máquina de gemelos sentado",
  "standing-calf-raises": "Máquina de gemelos de pie",
};
export const optionsFor = (e: Exercise, lib: Exercise[], items?: string[]) => {
  const floor: Record<string, string[]> = {
    "incline-dumbbell-press": ["push-ups", "wall-push-up"],
    "incline-bench-press": ["push-ups", "wall-push-up"],
    "flat-dumbbell-press": ["push-ups", "wall-push-up"],
    "smith-squat": ["chair-squat", "bodyweight-reverse-lunge"],
    "hack-squat": ["chair-squat", "bodyweight-reverse-lunge"],
    "leg-press": ["chair-squat", "bodyweight-reverse-lunge"],
    "dumbbell-rdl": ["glute-bridge"],
    "romanian-deadlift": ["glute-bridge"],
  };
  const ids = [
    ...(exerciseVariants[e.id] || []),
    ...(floor[e.id] || []),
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
    prefs = p.trainingPrefs || {},
    items = sessionGear(store);
  const ids = day.conditioning?.exerciseIds || day.exerciseIds;
  const selected: Exercise[] = [],
    omitted: string[] = [];
  for (const id of ids) {
    const e = lib.find((x) => x.id === id);
    if (!e) continue;
    const choices = [e, ...optionsFor(e, lib, items)];
    const vary = prefs.variety && ids.length > 3 && id === ids.at(-1);
    if (vary) choices.push(choices.shift()!);
    const pick = choices.find(
      (a) =>
        !prefs.avoid?.includes(a.id) &&
        available(a, items) &&
        !selected.some((x) => x.id === a.id),
    );
    if (pick) selected.push({ ...pick });
    if (!pick || pick.id !== e.id) omitted.push(e.name);
  }
  const emphasis: Record<string, RegExp> = {
    Espalda: /espalda|dorsal/i,
    Hombros: /deltoides/i,
    Brazos: /bíceps|tríceps/i,
    Piernas: /cuádriceps|glúteos|isquiotibiales/i,
  };
  const goal = emphasis[prefs.priority];
  if (goal && !day.conditioning) {
    const index = selected.findIndex((e) =>
      goal.test(e.muscles.split(" · ")[0]),
    );
    if (index > 0) selected.unshift(...selected.splice(index, 1));
  }
  // Estimates, not tempo instructions. Each station includes set-up and changeover.
  const budget =
      Number.isInteger(minutes) && minutes >= 6 && minutes <= 180
        ? Math.floor(minutes * 60)
        : 0,
    warmup =
      minutes >= 40 || (prefs.priority === "Movilidad" && minutes >= 10)
        ? 300
        : 180,
    rest = 90;
  const plan = { ...day },
    block = day.conditioning;
  let seconds = warmup;
  const result: Exercise[] = [];
  if (block && selected.length) {
    const step =
      block.format === "emom" ? 60 : block.workSeconds + block.restSeconds;
    const stations = selected.slice(
      0,
      Math.max(0, Math.floor((budget - warmup) / step)),
    );
    omitted.push(...selected.slice(stations.length).map((e) => e.name));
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
    const targets = new Map<string, number>();
    for (const e of selected) {
      const target = targetSets(e, minutes, returning);
      const initial = minutes > 30 ? Math.min(target, 3) : 1;
      const duration =
        firstSetSeconds(e) + (initial - 1) * additionalSetSeconds(e, rest);
      if (seconds + duration > budget) {
        omitted.push(e.name);
        continue;
      }
      seconds += duration;
      targets.set(e.id, target);
      result.push({ ...e, sets: initial });
    }
    // En sesiones cortas reparte el tiempo restante entre los ejercicios.
    // En las largas completa las series extra configuradas manualmente.
    let added = true;
    while (added) {
      added = false;
      for (const e of result) {
        const duration = additionalSetSeconds(e, rest);
        if (e.sets < targets.get(e.id)! && seconds + duration <= budget) {
          e.sets++;
          seconds += duration;
          added = true;
        }
      }
    }
  }
  plan.mobilityMinutes = 0;
  plan.walkMinutes = 0;
  plan.rope = undefined;
  plan.exerciseIds = result.map((e) => e.id);
  plan.cardio = (day.cardio || []).filter((c) => {
    if (seconds + c.minutes * 60 > budget) return false;
    seconds += c.minutes * 60;
    return true;
  });
  if (
    day.walkMinutes &&
    seconds + day.walkMinutes * 60 <= budget &&
    !plan.cardio.length
  ) {
    plan.walkMinutes = day.walkMinutes;
    seconds += day.walkMinutes * 60;
  }
  plan.sessionPhases = [
    { kind: "warmup", label: "Activación y práctica", minutes: warmup / 60 },
    {
      kind: block ? "conditioning" : "strength",
      label: "Trabajo y pausas",
      minutes:
        (seconds -
          warmup -
          plan.walkMinutes * 60 -
          plan.cardio.reduce((n, c) => n + c.minutes * 60, 0)) /
        60,
    },
    ...(plan.walkMinutes
      ? [
          {
            kind: "cardio" as const,
            label: cardioLabel("walk"),
            minutes: plan.walkMinutes,
          },
        ]
      : []),
    ...plan.cardio.map((c) => ({
      kind: "cardio" as const,
      label: cardioLabel(c.kind),
      minutes: c.minutes,
    })),
  ];
  return { plan, exercises: result, seconds, warmup, rest, omitted, returning };
}
export function launch(store: FitStore, date: string, work: Prepared) {
  if (profile(store).guideBlocked || profile(store).trainingPrefs?.alarm)
    throw Error("Revisa tu guía antes de entrenar.");
  const active = openSession(store);
  if (active) return active;
  if (
    !Number.isFinite(work.seconds) ||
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
  mode: "live" | "edit" = "live",
) {
  const row = store.list("workout_sessions").find((r) => r.id === id);
  if (!row || isOngoing(row) !== (mode === "live"))
    throw Error("El estado de la sesión cambió. Vuelve a abrirla.");
  if (
    mode === "edit" &&
    Object.keys(change).some(
      (key) =>
        ![
          "notes",
          "config",
          "drafts",
          "currentIndex",
          "plan",
          "exercises",
          "setCounts",
        ].includes(key),
    )
  )
    throw Error("Reanuda el entrenamiento para cambiar su estado.");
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
