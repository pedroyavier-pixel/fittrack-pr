import { complete, monday, machine } from "./session";
import type { FitStore, Row } from "./store";
import { shiftDate } from "./time";

export function progressWeeks(
  store: Pick<FitStore, "list">,
  date: string,
  weeks: number,
) {
  const start = shiftDate(monday(date), -7 * (weeks - 1));
  const result = Array.from({ length: weeks }, (_, i) => ({
    start: shiftDate(start, i * 7),
    sessions: 0,
    sets: 0,
    minutes: 0,
  }));
  // Calendario de Puerto Rico. Un día incompleto no se extrapola al domingo.
  function bucket(row: Row) {
    const day = row.local_date;
    if (!day || day < start || day > date) return;
    return result[
      Math.floor((Date.parse(day) - Date.parse(start)) / 604800000)
    ];
  }
  for (const row of store.list("workout_sessions")) {
    const group = bucket(row);
    if (group && complete(row)) group.sessions++;
  }
  for (const row of store.list("workout_sets")) {
    const group = bucket(row);
    if (group && row.data.completed === true) group.sets++;
  }
  for (const row of store.list("cardio_logs")) {
    const group = bucket(row),
      minutes = row.data.minutes;
    if (group && Number.isFinite(minutes) && minutes > 0)
      group.minutes += minutes;
  }
  return result;
}

export function comparable(rows: Row[]) {
  const groups = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const d = r.data;
    if (
      !d.completed ||
      !d.exerciseId ||
      !d.loadBasis ||
      !Number.isFinite(d.enteredWeightLb) ||
      !Number.isFinite(Number(d.reps)) ||
      Number(d.reps) <= 0 ||
      !r.local_date ||
      (machine(d.exerciseId) && !d.equipment)
    )
      continue;
    const key = JSON.stringify([
      d.exerciseId,
      d.equipment,
      d.loadBasis,
      d.barWeightLb,
      d.enteredWeightLb,
      d.bodyweightMode,
    ]);
    const byDay = groups.get(key) || new Map();
    byDay.set(
      r.local_date,
      Math.max(byDay.get(r.local_date) || 0, Number(d.reps)),
    );
    groups.set(key, byDay);
  }
  return [...groups]
    .filter(([, g]) => g.size >= 2)
    .map(([key, g]) => {
      const entries = [...g].sort(([a], [b]) => a.localeCompare(b));
      const [id, device, basis, bar, load, mode] = JSON.parse(key);
      return {
        id,
        bar,
        mode,
        entries,
        device,
        basis,
        load,
        first: entries.at(-2)![1],
        last: entries.at(-1)![1],
        date: entries.at(-1)![0],
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
