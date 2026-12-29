import type { Exercise } from "../data/training";

// Las sesiones breves dan prioridad a cubrir los movimientos del día.
export const defaultSets = (minutes: number) => (minutes <= 30 ? 2 : 3);

export function targetSets(e: Exercise, minutes: number, returning: boolean) {
  const target = e.manualSets || e.sets > 3 ? e.sets : defaultSets(minutes);
  return returning ? Math.min(2, target) : target;
}

export const firstSetSeconds = (e: Exercise) => 45 + (e.unilateral ? 90 : 45);
export const additionalSetSeconds = (e: Exercise, rest: number) =>
  rest + (e.unilateral ? 90 : 45);
