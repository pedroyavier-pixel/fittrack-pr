// Imported only by the dedicated demo build. No Auth, Realtime or backend writes.
import { FitStore } from "./lib/store";
import { prDate, weekday, shiftDate } from "./lib/time";
import { FitTrackShell } from "./App";
import { foods } from "./data/nutrition";
import { logFood } from "./components/Nutrition";

export function preview() {
  const store = new FitStore("local-synthetic-v2");
  store.hydrated = true;
  store.start = () => {
    const update = () => {
      store.online = navigator.onLine;
      store.emit();
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  };
  store.sync = async () => {
    store.cache.queue = [];
    store.persist();
  };
  const date = prDate();
  if (!store.list("user_profiles").length) {
    store.transaction(() => {
      store.save("user_profiles", {
        name: "Alex",
        unit: "lb",
        onboardingRequired: false,
        initialWeightLb: null,
        startDate: shiftDate(date, -45),
        trainingPrefs: { minutes: 25 },
      });
      store.save("user_goals", {
        trackingEnabled: false,
        kcal: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
      });
      const plan = [
        "incline-dumbbell-press",
        "seated-cable-row",
        "smith-squat",
      ];
      for (let i = 0; i < 7; i++) {
        const day = weekday(shiftDate(date, i)),
          which = [0, 3, 5].indexOf(i);
        const ids =
          [
            plan,
            [
              "dumbbell-rdl",
              "machine-shoulder-press",
              "lat-pulldown",
              "hammer-curl",
            ],
            ["leg-press", "flat-dumbbell-press", "dumbbell-row"],
          ][which] || [];
        store.save("meal_plans", { day, meals: [] });
        store.save("workout_plans", {
          day,
          type: which === -1 ? "rest" : "strength",
          title: which === -1 ? "Descanso" : "Cuerpo completo " + "ABC"[which],
          exerciseIds: ids,
          focus:
            [
              "Pecho, espalda y piernas",
              "Cadera, hombros y brazos",
              "Piernas, pecho y espalda",
            ][which] || "Recuperación",
          walkMinutes: 0,
        });
      }
      for (const i of [26, 21, 19, 16, 12, 10, 7, 5, 2]) {
        const day = shiftDate(date, -i);
        const at = day + "T15:00:00-04:00";
        const s = store.save(
          "workout_sessions",
          {
            title: "Entrenamiento de muestra",
            plan: { day: weekday(day), type: "strength" },
            startedAt: at,
            endedAt: day + "T15:24:00-04:00",
            finishedAt: day + "T15:24:00-04:00",
            exercises: [],
          },
          { local_date: day },
        );
        for (const [j, id] of plan.entries())
          store.save(
            "workout_sets",
            {
              exerciseId: id,
              exerciseName: [
                "Press inclinado",
                "Remo sentado",
                "Sentadilla en Smith",
              ][j],
              completed: true,
              reps: i > 5 ? 8 : 9,
              weightLb: [20, 40, 55][j],
              enteredWeightLb: [20, 40, 55][j],
              equipment: j ? "Estación " + j : "",
              loadBasis: j === 0 ? "per_hand" : "total",
              setNumber: 1,
              completedAt: at,
            },
            { session_id: s.id, local_date: day },
          );
        if (i % 2 === 0)
          store.save(
            "body_measurements",
            { weightLb: 162 + (i % 3), waistCm: 82 + i / 12 },
            { local_date: day },
          );
      }
      for (const f of foods.filter((f) => f.unit === "g").slice(0, 2))
        logFood(store, f, 85, "Almuerzo", shiftDate(date, -1));
    });
  }
  return <FitTrackShell userId={store.userId} testStore={store} />;
}
