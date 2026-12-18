import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  mode: "browser", appType: "custom", server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = path => vite.ssrLoadModule("/src/" + path + ".ts");
const { calculateStatistics } = await load("features/statistics/statisticsUtils");
const { getVisibleTasks, DEFAULT_FILTERS } = await load("features/tasks/taskUtils");
const { taskRequest } = await load("services/local/tasks");

test("Неделя начинается в понедельник выбранной даты, включая воскресенье", () => {
  const tasks = ["06", "07", "13", "14"].map(day => ({ date: "2026-12-" + day, status: "active" }));
  for (const selected of ["2026-12-07", "2026-12-13"]) {
    const visible = getVisibleTasks(tasks, selected, { ...DEFAULT_FILTERS, range: "week" });
    assert.deepEqual(visible, tasks.slice(1, 3));
  }
});

test("Просроченную задачу можно изменить, но нельзя перенести в другое прошлое", () => {
  const task = { id: 1, status: "active", date: "2020-01-01", title: "Алгебра", difficulty: "easy" };
  const edit = date => taskRequest({}, { tasks: [task] }, new URL("http://localhost/tasks/1"), "PUT",
    () => ({ title: "Геометрия", difficulty: "hard", date }));
  edit(task.date);
  assert.equal(task.title, "Геометрия");
  assert.throws(() => edit("2020-01-02"), /Нельзя перенести/);
});

test("Московская полночь делит фокус без паузы, очки относятся к дате отметки", () => {
  const sessions = [{ status: "interrupted", spaceId: "room", segments: [
    { startedAt: "2026-12-01T20:59:00Z", endedAt: "2026-12-01T21:00:20Z" },
    { startedAt: "2026-12-01T21:00:50Z", endedAt: "2026-12-01T21:01:00Z" },
  ] }];
  const tasks = [{ date: "2026-11-29", completedAt: "2026-12-01T21:00:01Z", status: "completed", difficulty: "hard" }];
  const day = date => calculateStatistics(tasks, sessions, "range", { from: date, to: date });
  assert.equal(day("2026-12-01").focusSeconds, 60);
  assert.equal(day("2026-12-02").roomSeconds, 30);
  assert.equal(day("2026-12-01").points, 0);
  assert.equal(day("2026-12-02").points, 30);
});
