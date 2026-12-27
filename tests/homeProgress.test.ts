import { vi, expect, it } from "vitest";
import { progressWeeks } from "../src/lib/homeProgress";
import type { Row, Table } from "../src/lib/store";
vi.mock("../src/lib/client", () => ({ supabase: {} }));
const row = (local_date: string, data: Row["data"]): Row => ({
  id: "r",
  user_id: "test",
  local_date,
  data,
});
it("suma entrenamientos cerrados, series realizadas y minutos por semana sin contar fechas futuras", () => {
  const entry = { endedAt: "ok", plan: { type: "strength" } };
  const list = (table: Table) =>
    (
      ({
        workout_sessions: [
          row("2026-12-27", entry),
          row("2026-12-28", { startedAt: "ok" }),
          row("2026-12-29", entry),
          row("2027-01-01", entry),
        ],
        workout_sets: [
          row("2026-12-28", { completed: true }),
          row("2026-12-28", { completed: false }),
          row("2026-11-04", { completed: true }),
        ],
        cardio_logs: [
          row("2026-12-28", { minutes: 13.5 }),
          row("2026-12-29", { minutes: 4 }),
          row("2026-12-29", { minutes: -1 }),
        ],
      }) as Partial<Record<Table, Row[]>>
    )[table] || [];
  const data = progressWeeks({ list }, "2026-12-29", 4);
  expect(data.at(-1)).toEqual({
    start: "2026-12-28",
    sessions: 1,
    sets: 1,
    minutes: 17.5,
  });
  expect(data[2].sessions).toBe(1);
  expect(data[0].sessions).toBe(0);
  expect(
    progressWeeks({ list: () => [] }, "2027-01-03", 8).map((w) => w.sessions),
  ).toEqual(Array(8).fill(0));
});
