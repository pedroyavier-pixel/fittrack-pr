import { exercises, type Exercise } from "../data/training";

// Alias de búsqueda. Los nombres visibles proceden siempre del catálogo actual.
export const spanishNames: Record<string, string> = {
  "incline-dumbbell-press": "Press inclinado con mancuernas",
  "seated-cable-row": "Remo sentado en polea",
  "hack-squat": "Sentadilla hack",
  "bench-press": "Press de banca con barra",
  "lat-pulldown": "Jalón al pecho",
  "lateral-raises": "Elevaciones laterales",
  "rope-triceps-pushdown": "Extensión de tríceps con cuerda",
  "dumbbell-biceps-curl": "Curl con mancuernas",
  "romanian-deadlift": "Peso muerto rumano con barra",
  "bulgarian-split-squat": "Sentadilla búlgara",
  "seated-leg-curl": "Curl femoral sentado",
  "standing-calf-raises": "Elevación de talones de pie",
  "cable-crunch": "Crunch en polea",
  "incline-bench-press": "Press inclinado con barra",
  "chest-supported-row": "Remo con pecho apoyado",
  "push-ups": "Flexiones",
  "neutral-grip-lat-pulldown": "Jalón con agarre neutro",
  "machine-shoulder-press": "Press de hombros en máquina",
  "rear-delt-fly": "Apertura posterior",
  "overhead-triceps-extension": "Extensión de tríceps sobre la cabeza",
  "hammer-curl": "Curl martillo",
  "leg-press": "Prensa de piernas",
  "hip-thrust": "Empuje de cadera",
  "lying-leg-curl": "Curl femoral acostado",
  "leg-extension": "Extensión de rodillas",
  "seated-calf-raises": "Elevación de talones sentado",
  "pallof-press": "Press Pallof",
  "smith-squat": "Sentadilla en Smith",
  "flat-dumbbell-press": "Press plano con mancuernas",
  "seated-dumbbell-shoulder-press": "Press de hombros sentado con mancuernas",
  "seated-arnold-press": "Arnold press sentado",
  "single-arm-cable-lateral-raise": "Elevación lateral en polea a un brazo",
  "seated-dumbbell-lateral-raise": "Elevación lateral sentado",
  "lying-dumbbell-triceps-extension":
    "Extensión de tríceps acostado con mancuernas",
  "ez-bar-curl": "Curl con barra EZ",
  "goblet-squat": "Sentadilla goblet",
  "bodyweight-reverse-lunge": "Zancada inversa",
  "goblet-split-squat": "Split squat goblet",
  "single-leg-barbell-rdl": "Peso muerto rumano a una pierna con barra",
  "exercise-ball-leg-curl": "Curl femoral con pelota",
  "standing-single-leg-dumbbell-calf-raise":
    "Elevación de talón a una pierna con mancuerna",
  "leg-press-calf-raise": "Elevación de gemelos en prensa",
  "seated-dumbbell-calf-raise": "Elevación de gemelos sentado con mancuernas",
  "single-leg-seated-dumbbell-calf-raise":
    "Elevación de gemelo sentado a una pierna",
  "weighted-crunch": "Crunch con carga",
  "standing-cable-crunch": "Crunch de pie en polea",
  "machine-reverse-fly": "Apertura posterior en máquina",
  "standing-cable-reverse-fly": "Apertura posterior en poleas",
  "single-leg-glute-bridge": "Puente de glúteos a una pierna",
  "half-kneeling-pallof-press": "Pallof press semiarrodillado",
  "half-kneeling-adductor-pallof-press":
    "Pallof press semiarrodillado con base lateral",
  "single-leg-machine-extension": "Extensión de cuádriceps a una pierna",
  "supported-sissy-squat": "Sissy squat con apoyo",
  "machine-assisted-pull-up": "Dominada asistida en máquina",
  "chair-squat": "Sentadilla a silla",
  "glute-bridge": "Puente de glúteos",
  "wall-push-up": "Flexión en pared",
  "dumbbell-row": "Remo con mancuerna a un brazo",
  "dumbbell-rdl": "Peso muerto rumano con mancuernas",
  beach_tennis: "Beach tennis",
  walk: "Caminata",
  run: "Correr / trotar",
  walk_run: "Alternar caminar y trotar",
  cycle: "Bicicleta",
  elliptical: "Elíptica",
  row: "Remo en máquina",
  swim: "Natación",
  stairs: "Escaleras / escaladora",
  dance: "Baile",
  rope: "Cuica / saltar la cuerda",
  hike: "Senderismo",
  adaptive: "Cardio adaptado",
  mobility: "Movilidad",
};

const english = new Map(exercises.map(({ id, name }) => [id, name]));

// Las sesiones anteriores guardaban copias de los nombres. Resolver por ID
// evita modificar su historial, pesos, series o datos personalizados.
export function exerciseName(id: string, saved?: string) {
  return english.get(id) || saved || id;
}
export const label = (e: Pick<Exercise, "id" | "name">) =>
  exerciseName(e.id, e.name);
