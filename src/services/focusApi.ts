import { USE_LOCAL_DATA } from "./apiMode";
import { ApiRequestError, apiRequest } from "./api";
import type { FinishFocusRequest, FocusHistoryEntry, FocusSession } from "../types/focus";

const SESSIONS = "/focus/sessions";

export async function getFocusSessions(): Promise<FocusHistoryEntry[]> {
  const history = await apiRequest<unknown>(SESSIONS);
  if (!Array.isArray(history) || history.some((item) => !item || typeof item !== "object")) {
    throw new ApiRequestError(502, "Данные фокуса недоступны");
  }
  return history.map(item => normalizeSession(item));
}

function normalizeSession<T extends object>(session: T): T {
  const remote = session as T & { roomId?: number | null };
  return remote.roomId != null ? { ...session, spaceId: String(remote.roomId) } : session;
}

function checkTimer(session: FocusSession | null | undefined): FocusSession {
  if (!session || !Number.isInteger(session.id) || !Number.isInteger(session.plannedSeconds) || session.plannedSeconds < 1
    || !Number.isFinite(session.focusedMs) || session.focusedMs < 0 || session.focusedMs > session.plannedSeconds * 1000
    || !Number.isFinite(Date.parse(session.startedAt)) || !Number.isFinite(Date.parse(session.serverTime))
    || (session.runningSince !== null && !Number.isFinite(Date.parse(session.runningSince)))
    || (session.status !== "active" && session.status !== "completed" && session.status !== "interrupted")) {
    throw new ApiRequestError(502, "Сервер не вернул данные таймера");
  }
  return normalizeSession(session);
}

export async function getActiveFocusSession() {
  const session = await apiRequest<FocusSession | null | undefined>(`${SESSIONS}/active`);
  if (session == null) return undefined;
  const active = checkTimer(session);
  if (active.status !== "active") throw new ApiRequestError(502, "Сервер не вернул активную сессию");
  return active;
}

export async function startFocusSession(plannedSeconds: number, spaceId?: string, replaceSessionId?: number) {
  const session = checkTimer(await apiRequest<FocusSession>(SESSIONS, {
    method: "POST",
    body: JSON.stringify(!USE_LOCAL_DATA && spaceId
      ? { roomId: Number(spaceId), replaceSessionId }
      : { plannedSeconds, spaceId, replaceSessionId }),
  }));
  if (session.status !== "active" || session.runningSince === null) throw new ApiRequestError(502, "Сервер не подтвердил запуск таймера");
  return session;
}

export async function setFocusPaused(id: number, paused: boolean) {
  const session = checkTimer(await apiRequest<FocusSession>(`${SESSIONS}/${id}/${paused ? "pause" : "resume"}`, { method: "POST" }));
  if (session.id !== id || (session.status === "active" && (session.runningSince === null) !== paused)) {
    throw new ApiRequestError(502, "Сервер не подтвердил изменение таймера");
  }
  return session;
}

export async function finishFocusSession(id: number, input: FinishFocusRequest) {
  const session = checkTimer(await apiRequest<FocusSession>(`${SESSIONS}/${id}/finish`, {
    method: "POST",
    body: JSON.stringify(input),
  }));
  if (session.id !== id || session.status === "active" || !Number.isFinite(Date.parse(session.endedAt ?? ""))) {
    throw new ApiRequestError(502, "Сервер не подтвердил сохранение сессии");
  }
  return session;
}
