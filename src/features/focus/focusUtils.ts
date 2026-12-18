import type { UserId } from "../../types/auth";
import type { FinishFocusRequest, FocusSession } from "../../types/focus";

import { USE_LOCAL_DATA } from "../../services/apiMode";
import type { FocusSummary } from "./FocusContext";

export function getFocusedMs(session: FocusSession, serverNow: number): number {
  const runningMs = session.runningSince ? Math.max(0, serverNow - Date.parse(session.runningSince)) : 0;
  return Math.min(session.plannedSeconds * 1000, session.focusedMs + runningMs);
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return [hours && `${hours} ч`, minutes && `${minutes} мин`, rest && `${rest} с`].filter(Boolean).join(" ") || "0 с";
}

interface PendingFinish extends FinishFocusRequest {
  sessionId: number;
  summary?: FocusSummary;
}

const pendingPrefix = USE_LOCAL_DATA ? "studyhub-local-focus-pending" : "studyhub-focus-pending";
const pendingKey = (userId: UserId) => `${pendingPrefix}:${userId}`;

// Храним только ID для проверки результата после закрытия браузера.
export function rememberTimer(userId: UserId, id: number | null) {
  try {
    const key = pendingKey(userId) + ":active";
    if (id === null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(id));
  } catch { /* Сама сессия хранится на сервере. */ }
}

export function rememberedTimer(userId: UserId) {
  try {
    return Number(localStorage.getItem(pendingKey(userId) + ":active")) || null;
  } catch { return null; }
}

export function readPending(userId: UserId): PendingFinish | null {
  try {
    return JSON.parse(localStorage.getItem(pendingKey(userId)) ?? "null") as PendingFinish | null;
  } catch {
    return null;
  }
}

export function writePending(userId: UserId, item: PendingFinish | null): boolean {
  try {
    if (item) localStorage.setItem(pendingKey(userId), JSON.stringify(item));
    else localStorage.removeItem(pendingKey(userId));
    return true;
  } catch {
    return false;
  }
}
