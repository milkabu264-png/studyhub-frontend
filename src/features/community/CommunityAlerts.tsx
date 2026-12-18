import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { change, invitationsPath, refresh, useAction, type Community } from "./community";
import { notify } from "../settings/preferences";
import "./Coworking.css";

export default function CommunityAlerts({ data, received }: { data: Community; received: number }) {
  const { pathname } = useLocation();
  const previous = useRef(new Set<string>());
  const [dismissed, setDismissed] = useState<string[]>([]);
  const { run, busy } = useAction();
  const invites = data.rooms.filter(r => r.invitationId);
  const room = invites.find(r => !dismissed.includes(r.invitationId!));

  useEffect(() => {
    const events = new Map<string, string>();
    for (const r of data.rooms) {
      if (r.invitationId) events.set(r.invitationId, "@" + r.invitedBy + " приглашает вас в комнату „" + r.name + "“");
    }
    for (const c of data.contacts) {
      if (c.state === "received") events.set("friend-" + c.id, "Запрос в друзья от @" + c.nickname);
    }
    for (const [id, text] of events) if (!previous.current.has(id)) notify(text, id);
    previous.current = new Set(events.keys());
  }, [data]);

  // Сроки приходят вместе с серверным временем. Не перезапускаем отсчёт при обновлении вкладки.
  useEffect(() => {
    const times = data.rooms.flatMap(r => [r.expiresAt, r.emptyUntil]);
    const next = Math.min(...[data.nextChangeAt, ...times].filter(Boolean).map(t => Date.parse(t!)));
    if (!Number.isFinite(next)) return;
    const remaining = next - Date.parse(data.serverTime) - (Date.now() - received);
    const timer = window.setTimeout(() => refresh("*"), Math.max(50, remaining + 10));
    return () => window.clearTimeout(timer);
  }, [data, received]);

  if (!room || pathname === invitationsPath) return null;
  const dismiss = () => setDismissed(ids => [...ids, room.invitationId!]);
  return <aside className="co co-invitation co-box" role="status">
    <div className="co-between">
      <strong>Приглашение в комнату</strong>
      <button className="co-icon" aria-label="Закрыть уведомление" onClick={dismiss}><X size={17} /></button>
    </div>
    <p>@{room.invitedBy} приглашает вас в комнату „{room.name}“</p>
    <div className="co-actions">
      <Link to={invitationsPath} onClick={dismiss} className="button button-primary">К приглашениям</Link>
      <button className="co-text" disabled={busy} onClick={() => void run(async () => {
        await change("/spaces/" + room.id + "/invitation?invitation=" + room.invitationId, "DELETE");
        refresh();
      })}>Отклонить</button>
    </div>
  </aside>;
}
