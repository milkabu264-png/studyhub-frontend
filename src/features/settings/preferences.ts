const notificationKey = "studyhub:notifications";

export function notificationsEnabled() {
  return "Notification" in window && Notification.permission === "granted" &&
    localStorage.getItem(notificationKey) === "yes";
}

export async function allowNotifications(value: boolean) {
  if (!value) {
    localStorage.removeItem(notificationKey);
    return false;
  }
  if ("Notification" in window && await Notification.requestPermission() === "granted") {
    localStorage.setItem(notificationKey, "yes");
    return true;
  }
  return false;
}

export function notify(body: string, tag: string) {
  if (!notificationsEnabled()) return;
  try {
    const message = new Notification("StudyHub", { body, tag });
    message.onclick = () => { window.focus(); message.close(); };
  } catch { /* Уведомления в самом приложении доступны и без системных. */ }
}
