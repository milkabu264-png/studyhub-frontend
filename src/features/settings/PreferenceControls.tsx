import { useState } from "react";
import { allowNotifications, notificationsEnabled } from "./preferences";

export default function Preferences() {
  const [enabled, setEnabled] = useState(notificationsEnabled);
  const [hint, setHint] = useState("");
  return <section className="settings-section">
    <h2>Уведомления</h2>
    <label><input type="checkbox" checked={enabled} onChange={async event => {
      const requested = event.target.checked;
      const allowed = await allowNotifications(requested).catch(() => false);
      setEnabled(allowed);
      setHint(requested && !allowed ? "Разрешите уведомления для этого сайта в настройках браузера." : "");
    }} /> Уведомления браузера</label>
    <p className="settings-section-hint" role="status">{hint || "Показывать запросы в друзья, приглашения и завершение фокуса, пока сайт открыт."}</p>
  </section>;
}
