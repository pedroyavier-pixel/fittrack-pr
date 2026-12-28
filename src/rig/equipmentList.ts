import type { MotionId } from "./catalog";

// Weight variants depict the apparatus only. Logged loads are independent.
const bar = ["barbell", "plate-45lb"] as const;
const rope = ["tower", "rope-double"] as const;
const handle = ["tower", "stirrup"] as const;
const light = "dumbbell-10lb",
  medium = "dumbbell-20lb",
  heavy = "dumbbell-30lb";
const equipment = {
  "bench-press": ["bench", ...bar],
  "incline-bench-press": ["bench", ...bar],
  "incline-dumbbell-press": ["bench", heavy],
  "flat-dumbbell-press": ["bench", heavy],
  "seated-arnold-press": ["bench", medium],
  "seated-dumbbell-shoulder-press": ["bench", medium],
  "lying-dumbbell-triceps-extension": ["bench", light],
  "seated-dumbbell-lateral-raise": ["bench", light],
  "lateral-raises": [light],
  "dumbbell-biceps-curl": [medium],
  "hammer-curl": [medium],
  "ez-bar-curl": ["ez", "plate-10lb"],
  "dumbbell-rdl": [medium],
  "dumbbell-row": ["bench", medium],
  "chest-supported-row": ["bench", medium],
  "rear-delt-fly": ["bench", light],
  "standing-single-leg-dumbbell-calf-raise": [medium],
  "seated-dumbbell-calf-raise": ["bench", heavy],
  "single-leg-seated-dumbbell-calf-raise": ["bench", heavy],
  "goblet-squat": [heavy],
  "goblet-split-squat": [heavy],
  "bulgarian-split-squat": ["bench"],
  "romanian-deadlift": bar,
  "single-leg-barbell-rdl": ["barbell", "plate-25lb"],
  "hip-thrust": ["bench", ...bar],
  "weighted-crunch": ["plate-25lb"],
  "smith-squat": ["smith"],
  "lat-pulldown": ["lat-pulldown"],
  row: ["straight"],
  adaptive: ["bench"],
  "neutral-grip-lat-pulldown": ["lat-pulldown", "neutral-close"],
  "seated-cable-row": ["bench", "tower", "row-v"],
  "pallof-press": handle,
  "half-kneeling-pallof-press": handle,
  "half-kneeling-adductor-pallof-press": handle,
  "single-arm-cable-lateral-raise": handle,
  "standing-cable-reverse-fly": ["dual-cable", "stirrup"],
  "rope-triceps-pushdown": rope,
  "overhead-triceps-extension": rope,
  "cable-crunch": rope,
  "standing-cable-crunch": rope,
  "leg-press": ["plate-45lb"],
  "leg-press-calf-raise": ["plate-45lb"],
  "hack-squat": ["plate-45lb"],
  "machine-shoulder-press": ["bench", "plate-25lb"],
  "machine-reverse-fly": ["tower", "bench"],
  "machine-assisted-pull-up": ["tower", "lat-wide"],
  "standing-calf-raises": ["plate-25lb"],
  "seated-calf-raises": ["plate-25lb", "bench"],
  "lying-leg-curl": ["bench", "plate-10lb"],
  "leg-extension": ["plate-10lb", "bench"],
  "single-leg-machine-extension": ["plate-5lb", "bench"],
  "seated-leg-curl": ["plate-10lb", "bench"],
} as const satisfies Partial<Record<MotionId, readonly string[]>>;
export type EquipmentId = (typeof equipment)[keyof typeof equipment][number];
export function assetsFor(id: MotionId): readonly EquipmentId[] {
  return Object.hasOwn(equipment, id)
    ? equipment[id as keyof typeof equipment]
    : [];
}
export const library = [...new Set(Object.values(equipment).flat())];
