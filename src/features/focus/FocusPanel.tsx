import { useState, type FormEvent } from "react";

import { FOCUS_MAX_SECONDS } from "../../types/focus";
import useFocus from "./useFocus";
import type { FocusSaveStatus } from "./FocusContext";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import { formatClock, formatDuration } from "./focusUtils";

import "./FocusPanel.css";

const SAVE_MESSAGES: Record<FocusSaveStatus, string> = {
  saving: "Сохраняем сессию…",
  pending: "Результат ожидает сохранения",
  saved: "Сессия сохранена.",
  failed: "Не удалось сохранить сессию.",
};

export default function FocusPanel({ spaceId }: { spaceId?: string; initialMinutes?: number }) {
  const focus = useFocus();
  const confirm = useConfirm();

  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("25");

  const active = focus.phase === "running" || focus.phase === "paused";
  const switching = active && focus.spaceId !== (spaceId ?? null);

  async function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (switching && !await confirm({
      title: spaceId ? "Начать фокус в комнате?" : "Начать личный фокус?",
      text: (spaceId ? "Личный таймер остановится." : "Фокус в комнате прервётся.") +
        " Время без учёта пауз будет учтено в вашей личной статистике.",
      confirmText: spaceId ? "Начать фокус в комнате" : "Начать личный фокус",
    })) return;
    await focus.start(spaceId ? FOCUS_MAX_SECONDS : Number(hours) * 3600 + Number(minutes) * 60, spaceId);
  }

  async function handleStop() {
    if (await confirm({
      title: "Завершить фокус?",
      text: "Время без учёта пауз будет учтено в вашей личной статистике.",
      confirmText: "Завершить",
    })) await focus.stop();
  }

  const saveNotice = focus.saveStatus && (
    <p className={focus.saveStatus === "failed" ? "focus-error" : "focus-caption"} role="status">
      {focus.saveError ?? SAVE_MESSAGES[focus.saveStatus]}
    </p>
  );

  // ---------- итог сессии ----------

  if (focus.phase === "finished" && focus.summary && (focus.summary.spaceId ?? null) === (spaceId ?? null)) {
    const isCompleted = focus.summary.status === "completed";

    return (
      <div className="focus-panel focus-panel-finished" role="status">
        <p className="focus-finished-title">{isCompleted ? spaceId ? "Фокус завершён" : "Время вышло" : "Фокус остановлен"}</p>

        <p className="focus-finished-text">
          Фокус длился {formatDuration(focus.summary.focusedSeconds)}
          {!isCompleted && ` из ${formatDuration(focus.summary.plannedSeconds)}`}.
        </p>

        {saveNotice}
        {isCompleted && focus.soundBlocked && (
          <p className="focus-sound-hint">
            Разрешите звук для этого сайта
          </p>
        )}

        <button type="button" className="button button-primary" onClick={focus.dismissSummary}>
          Готово
        </button>
      </div>
    );
  }

  // ---------- таймер идёт или на паузе ----------

  if (active && !switching) {
    const done = 1 - focus.remainingMs / (focus.plannedSeconds * 1000);

    return (
      <div className="focus-panel">
        <strong>{spaceId ? "В фокусе" : "Осталось"}</strong>
        <p className={focus.phase === "paused" ? "focus-clock focus-clock-paused" : "focus-clock"} aria-live="off">
          {formatClock(spaceId ? focus.elapsedMs : focus.remainingMs)}
        </p>

        <p className="focus-caption">
          {focus.phase === "paused" ? "На паузе · " : ""}{spaceId ? "без учёта пауз" : "таймер на " + formatDuration(focus.plannedSeconds)}
        </p>

        <div className="focus-progress" aria-hidden="true">
          <div className="focus-progress-fill" style={{ width: `${Math.min(100, done * 100)}%` }} />
        </div>

        <div className="focus-actions">
          {focus.phase === "running" ? (
            <button type="button" className="button" onClick={focus.pause} disabled={focus.busy || focus.remainingMs === 0}>
              Пауза
            </button>
          ) : (
            <button type="button" className="button button-primary" onClick={focus.resume} disabled={focus.busy}>
              Продолжить
            </button>
          )}

          <button type="button" className="button" onClick={() => void handleStop()} disabled={focus.busy || focus.remainingMs === 0}>
            Завершить
          </button>
        </div>
        {focus.error && <p className="focus-error" role="alert">{focus.error}</p>}
      </div>
    );
  }

  // ---------- выбор времени ----------

  return (
    <form className="focus-panel" onSubmit={handleStart}>
      {saveNotice}
      {spaceId ? <>
        <p className="focus-clock">00:00</p>
        <p className="focus-caption">{switching
          ? "У вас запущен личный фокус. Участники комнаты его не видят. Чтобы начать фокус здесь, нажмите „Начать фокус“."
          : "До 12 часов без учёта пауз"}</p>
      </> : <>
        <p className="focus-question">На сколько сосредоточиться?</p>
        <div className="focus-inputs">
          <label>
            <input id="focusHours" type="number" aria-label="Часы" min="0" max="12" value={hours} required
              onChange={event => {
                setHours(event.target.value);
                if (event.target.valueAsNumber === 12) setMinutes("0");
                focus.clearError();
              }} /> ч
          </label>
          <label>
            <input id="focusMinutes" type="number" aria-label="Минуты" min={Number(hours) ? 0 : 1}
              max={Number(hours) === 12 ? 0 : 59} value={minutes} required
              onChange={event => { setMinutes(event.target.value); focus.clearError(); }} /> мин
          </label>
        </div>
      </>}
      {focus.error && <p className="focus-error" role="alert">{focus.error}</p>}
      {focus.restoreError && (
        <div className="focus-actions">
          <p className="focus-error" role="alert">{focus.restoreError}</p>
          <button type="button" className="button" onClick={focus.retryActive} disabled={focus.busy}>
            Проверить таймер снова
          </button>
        </div>
      )}

      <button type="submit" className="button button-primary focus-start" disabled={focus.busy || !focus.canStart}>
        {spaceId ? "Начать фокус" : "Начать"}
      </button>

      {!spaceId && <p className="focus-note">От 1 минуты до 12 часов</p>}
    </form>
  );
}
