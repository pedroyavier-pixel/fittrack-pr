import data from "./anatomy.json";
import labels from "./muscles.json";
import regions from "./regions.json";
export type MotionId = keyof typeof data;
export type Area = keyof typeof labels;
export type Anatomy = {
  primary: string[];
  secondary: string[];
  equipment: string;
  detail: string;
  source?: string;
  side?: string;
  cardio?: boolean;
};
export function anatomy(id: string): Anatomy | undefined {
  return Object.hasOwn(data, id) ? data[id as MotionId] : undefined;
}
export const muscleNames = (keys: string[]) =>
  keys.map((k) => labels[k as Area]).join(", ");
export const hiddenRegions = (a: Anatomy) =>
  [...a.primary, ...a.secondary].filter((k) => !Object.hasOwn(regions, k));
