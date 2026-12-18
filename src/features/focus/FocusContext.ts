import { createContext } from "react";

//idle — таймер не запущен; running — идёт; paused — на паузе; finished — показываем итог
export type FocusPhase = | "idle" | "running" | "paused" | "finished";

export interface FocusSummary {
  sessionId: number;
  spaceId?: string | null;
  status: "completed" | "interrupted";
  focusedSeconds: number;
  plannedSeconds: number;
}

export type FocusSaveStatus = "saving" | "pending" | "saved" | "failed";

export interface FocusController {
  phase: FocusPhase;
  spaceId: string | null;
  remainingMs: number;
  elapsedMs: number;
  busy: boolean;
  canStart: boolean;
  restoreError: string | null;
  plannedSeconds: number;
  summary: FocusSummary | null;
  saveStatus: FocusSaveStatus | null;
  saveError: string | null;
  error: string | null;
  //звук окончания заблокирован браузером — показываем подсказку
  soundBlocked: boolean;

  start: (seconds: number, spaceId?: string) => Promise<boolean>;
  retryActive: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => Promise<void>;
  dismissSummary: () => void;
  clearError: () => void;
}

export const FocusContext = createContext<FocusController | null>(null);
