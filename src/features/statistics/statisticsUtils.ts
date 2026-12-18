import type { Task } from "../../types/task";
import { POINTS_BY_DIFFICULTY } from "../../types/task";
import type { FocusHistoryEntry, FocusPause } from "../../types/focus";
import type { DateRange, Statistics, StatisticsPeriod } from "../../types/statistics";
import { addDays } from "../tasks/taskUtils";

const moscow = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" });
export const statisticsDay = (date: Date) => moscow.format(date);
const midnight = (day: string) => Date.parse(day + "T00:00:00+03:00");

export const PERIOD_LABELS: Record<StatisticsPeriod, string> = {
  day: "День",
  week: "Неделя",
  month: "Месяц",
  range: "Диапазон дат",
  all: "Всё время",
};

const PERIOD_DAYS = { day: 1, week: 7, month: 30 };

function activeIntervals(start: number, end: number, pauses: FocusPause[]): [number, number][] | null {
  const gaps = pauses.map((pause): [number, number] => [
    Date.parse(pause?.pausedAt ?? ""), pause?.resumedAt === null ? end : Date.parse(pause?.resumedAt ?? ""),
  ]).sort(([a], [b]) => a - b);
  const intervals: [number, number][] = [];
  let cursor = start;
  for (const [pausedAt, resumedAt] of gaps) {
    if (!(cursor <= pausedAt && pausedAt <= resumedAt && resumedAt <= end)) return null;
    intervals.push([cursor, pausedAt]);
    cursor = resumedAt;
  }
  intervals.push([cursor, end]);
  return intervals;
}

export function calculateStatistics(
  tasks: Task[],
  focusSessions: FocusHistoryEntry[] | null,
  period: StatisticsPeriod,
  selectedRange: DateRange,
  now = new Date(),
): Statistics {
  const today = statisticsDay(now);
  const range = period === "range" ? selectedRange : {
    from: period === "all" ? "" : addDays(today, 1 - PERIOD_DAYS[period]),
    to: today,
  };
  const inPeriod = (day: string) => day >= range.from && day <= range.to;
  const byDifficulty = { easy: 0, medium: 0, hard: 0 };
  const completedByDate = new Map<string, number>();
  let firstActivity = today;
  let points = 0;
  let totalPoints = 0;
  let completed = 0;
  let failed = 0;

  for (const task of tasks) {
    if (!task.completedAt || task.status === "active") continue;
    const day = statisticsDay(new Date(task.completedAt));
    if (task.status === "completed") totalPoints += POINTS_BY_DIFFICULTY[task.difficulty];
    if (!inPeriod(day)) continue;
    if (day < firstActivity) firstActivity = day;
    if (task.status === "failed") {
      failed += 1;
    } else {
      completed += 1;
      points += POINTS_BY_DIFFICULTY[task.difficulty];
      byDifficulty[task.difficulty] += 1;
      completedByDate.set(day, (completedByDate.get(day) ?? 0) + 1);
    }
  }

  const from = range.from ? midnight(range.from) : -Infinity;
  const until = midnight(addDays(range.to, 1));
  let focusedMs = 0;
  let roomMs = 0;
  let focusAvailable = focusSessions !== null;
  let focusNeedsIntervals = false;
  for (const session of focusSessions ?? []) {
    if (session.status === "active") continue;
    if (session.status !== "completed" && session.status !== "interrupted") {
      focusAvailable = false;
      continue;
    }

    const start = Date.parse(session.startedAt ?? "");
    const end = Date.parse(session.endedAt ?? "");
    const reported = session.focusedMs ?? (session.focusedSeconds ?? NaN) * 1000;
    let intervals: [number, number][] | null = null;
    if (Array.isArray(session.segments) && session.segments.length > 0) {
      const segments = session.segments.map((segment): [number, number] => [
        Date.parse(segment?.startedAt ?? ""), Date.parse(segment?.endedAt ?? ""),
      ]);
      if (segments.every(([from, to]) => from <= to)) intervals = segments;
    } else if (Array.isArray(session.pauses) && start <= end) {
      // Older records may have a total duration but no pause history.
      if (session.pauses.length > 0 || !Number.isFinite(reported) || Math.abs(end - start - reported) < 1000) {
        intervals = activeIntervals(start, end, session.pauses);
      }
    }

    if (intervals) {
      for (const [intervalStart, intervalEnd] of intervals) {
        const overlap = Math.min(intervalEnd, until) - Math.max(intervalStart, from);
        if (overlap <= 0) continue;
        focusedMs += overlap;
        if (session.spaceId) roomMs += overlap;
        const day = statisticsDay(new Date(intervalStart));
        if (day < firstActivity) firstActivity = day;
      }
    } else if (Number.isFinite(reported) && reported >= 0 && Number.isFinite(end)) {
      if (reported === 0 || end <= from || start >= until) continue;
      if ((start >= from || from === -Infinity) && end <= until) {
        focusedMs += reported;
        if (session.spaceId) roomMs += reported;
        const day = statisticsDay(new Date(Number.isFinite(start) ? start : end));
        if (day < firstActivity) firstActivity = day;
      } else {
        // A total alone cannot identify how much activity occurred on either side of the period boundary.
        focusAvailable = false;
        focusNeedsIntervals = true;
      }
    } else {
      focusAvailable = false;
    }
  }
  const focusSeconds = focusAvailable ? Math.floor(focusedMs / 1000) : null;

  return {
    points, totalPoints, completed, failed, byDifficulty, focusSeconds, focusNeedsIntervals,
    roomSeconds: Math.floor(roomMs / 1000),
    activity: { range: { from: range.from || firstActivity, to: range.to }, completedByDate },
  };
}
