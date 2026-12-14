import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { communityPath, friendsPath, type Person } from "./community";

export function Tabs({ friends = false, requests = 0 }: { friends?: boolean; requests?: number }) {
  return <nav className="co-tabs" aria-label="Коворкинг">
    <Link to={communityPath} aria-current={friends ? undefined : "page"}>Пространства</Link>
    <Link to={friendsPath} aria-current={friends ? "page" : undefined}>Друзья
      {requests > 0 && <span className="co-count">{requests}</span>}
    </Link>
  </nav>;
}

export function Avatar({ person }: { person: Person }) {
  const initials = person.nickname.startsWith("study_") ? String(person.id).slice(-2) : person.nickname[0].toUpperCase();
  return <span aria-hidden="true" className={"co-avatar co-tone-" + (person.id % 5)}>{initials}</span>;
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog className="co-modal" ref={dialog} onCancel={close} aria-label={title}>
    <div className="co-between">
      <h2>{title}</h2>
      <button type="button" aria-label="Закрыть" className="co-icon" onClick={close}><X size={20} /></button>
    </div>
    {children}
  </dialog>;
}

export function Retry({ error, reload }: { error: string; reload: () => void }) {
  return <div role="alert" className="co-notice">
    {error} <button type="button" className="co-text" onClick={reload}>Повторить</button>
  </div>;
}
