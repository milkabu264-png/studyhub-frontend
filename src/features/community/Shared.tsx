import { NavLink } from "react-router-dom";
import { communityPath, friendsPath, invitationsPath, roomPath, type Community, type Person, type RoomInfo } from "./community";
import { capacityOf } from "./spaceOptions";

export function OccupancyBar({ room }: { room: RoomInfo }) {
  const capacity = capacityOf(room);
  return <progress className="co-occupancy-bar" aria-label="Занято мест"
    aria-valuetext={`${room.memberCount} из ${capacity}`} value={room.memberCount} max={capacity} />;
}

export function Tabs({ community }: { community: Community }) {
  const requests = community.contacts.filter(c => c.state === "received").length;
  const invitations = community.rooms.filter(room => room.invitedBy && !room.joined).length;
  const current = community.rooms.find(r => r.joined);
  return <nav className="co-tabs" aria-label="Коворкинг">
    <NavLink to={communityPath} end>Поиск комнат</NavLink>
    <NavLink to={friendsPath}>Друзья
      {requests > 0 && <span className="co-count">{requests}</span>}
    </NavLink>
    <NavLink to={invitationsPath}>Приглашения
      {invitations > 0 && <span className="co-count">{invitations}</span>}
    </NavLink>
    {current && <NavLink to={roomPath(current.id)}>Текущая комната</NavLink>}
  </nav>;
}

export function Avatar({ person }: { person: Person }) {
  const initials = person.nickname.startsWith("study_") ? String(person.id).slice(-2) : person.nickname[0].toUpperCase();
  return <span aria-hidden="true" className={"co-avatar co-tone-" + ((typeof person.id === "number" ? person.id : parseInt(person.id.slice(0, 6), 16)) % 5)}>{initials}</span>;
}

export function Retry({ error, reload }: { error: string; reload: () => void }) {
  return <div role="alert" className="co-notice">
    {error} <button type="button" className="co-text" onClick={reload}>Повторить</button>
  </div>;
}
