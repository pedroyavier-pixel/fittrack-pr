const acsm = "https://acsm.org/resistance-training-guidelines-update-2026/";
export const rules = {
  consistency: {
    kind: "Evidencia",
    source: acsm,
    population: "Adultos sanos",
    text: "El entrenamiento regular de los grupos musculares principales importa más que la complejidad del programa.",
    limits: "No identifica una rutina óptima individual.",
  },
  budget: {
    kind: "Regla práctica",
    source: acsm,
    population: "Personas con una guía activa",
    text: "Con poco tiempo se conserva la práctica de los movimientos y se reduce el volumen.",
    limits:
      "Los minutos por estación y el umbral para retomar son estimaciones editables del producto.",
  },
  load: {
    kind: "Regla práctica",
    source: acsm,
    population: "Adultos con registros comparables",
    text: "Solo se ofrece un incremento si completaste el rango con margen y técnica estable.",
    limits:
      "El incremento y el criterio de repeticiones en reserva son prudenciales. No estiman tu máximo.",
  },
  activity: {
    kind: "Preferencia",
    source:
      "https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html",
    population: "Adultos",
    text: "Puedes elegir caminar y otras actividades según tus preferencias.",
    limits:
      "La intensidad depende del esfuerzo individual. Los pasos no se convierten en sesiones de fuerza.",
  },
  protein: {
    kind: "Evidencia",
    source: "https://pubmed.ncbi.nlm.nih.gov/28698222/",
    population: "Adultos sanos que entrenan fuerza",
    text: "La proteína se muestra como parte del registro diario.",
    limits:
      "Los estudios de suplementación no determinan tu objetivo personal.",
  },
  nutrition: {
    kind: "Regla práctica",
    source: "https://pubmed.ncbi.nlm.nih.gov/34623696/",
    population: "Adultos en estudios de fuerza con déficit energético",
    text: "No se ajustan calorías por una sola medición.",
    limits:
      "El estudio examina masa magra y fuerza. No prescribe una dieta ni una meta de peso.",
  },
} as const;
export const reviewInfo = {
  version: 1,
  date: "2026-12-27",
  tests: [
    "quick.test.ts",
    "adapt.test.ts",
    "training-design.test.ts",
    "personalization.test.ts",
  ],
};
