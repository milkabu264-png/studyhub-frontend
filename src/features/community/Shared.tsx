import { useEffect, useRef, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { X } from "lucide-react";
import { communityPath, friendsPath, mySpacesPath, type Community, type Person, type RoomInfo } from "./community";
import { capacityOf } from "./spaceOptions";

export function OccupancyBar({ room }: { room: RoomInfo }) {
  const capacity = capacityOf(room);
  return <progress className="co-occupancy-bar" aria-label="Занято мест"
    aria-valuetext={`${room.memberCount} из ${capacity}`} value={room.memberCount} max={capacity} />;
}

export function Tabs({ community }: { community: Community }) {
  const requests = community.contacts.filter(c => c.state === "received").length;
  const invitations = community.rooms.filter(room => room.invitedBy && !room.joined).length;
  return <nav className="co-tabs" aria-label="Коворкинг">
    <NavLink to={communityPath} end>Поиск пространств</NavLink>
    <NavLink to={mySpacesPath}>Мои пространства
      {invitations > 0 && <span className="co-count">{invitations}</span>}
    </NavLink>
    <NavLink to={friendsPath}>Друзья
      {requests > 0 && <span className="co-count">{requests}</span>}
    </NavLink>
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
