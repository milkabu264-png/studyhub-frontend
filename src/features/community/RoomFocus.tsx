import { formatClock } from "../focus/focusUtils";
import type { Participant } from "./community";

export function TimerStatus({ member, now }: { member: Participant; now: number }) {
  const running = member.runningSince !== null;
  const elapsed = (member.focusedMs ?? 0) + (member.runningSince ? Math.max(0, now - Date.parse(member.runningSince)) : 0);
  if (!member.plannedSeconds || elapsed >= member.plannedSeconds * 1000)
    return <span className="co-status">Не в фокусе</span>;
  return <>
    <span className={"co-status " + (running ? "running" : "paused")}>{running ? "В фокусе" : "На паузе"}</span>
    <span className="co-elapsed">{formatClock(Math.floor(elapsed / 1000) * 1000)}</span>
  </>;
}
