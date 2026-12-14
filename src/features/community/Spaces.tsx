import Modal from "../../components/Modal/Modal";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Globe2, LockKeyhole, Plus, UsersRound } from "lucide-react";
import { change, communityPath, refresh, roomPath, useAction, type RoomInfo } from "./community";
import { OccupancyBar } from "./Shared";
import Catalog from "./Catalog";
import { capacityOf, categories, categoryOf, formats, isFull, MAX_CAPACITY, MIN_CAPACITY } from "./spaceOptions";
import { FOCUS_MAX_SECONDS, FOCUS_MIN_SECONDS } from "../../types/focus";

export function SpaceForm({ room, close }: { room?: RoomInfo; close: () => void }) {
  const { busy, run, error } = useAction(true);
  const navigate = useNavigate();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      name: form.get("name"), goal: form.get("goal"), closed: room?.closed ?? form.get("type") === "closed",
      category: form.get("category"), format: form.get("format"),
      capacity: Number(form.get("capacity")),
      focusMinutes: Number(form.get("focusMinutes")),
    };
    void run(async () => {
      if (room) {
        await change("/spaces/" + room.id, "PUT", input);
        refresh("space/" + room.id);
      } else {
        const id = await change<string>("/spaces", "POST", input);
        navigate(roomPath(id));
      }
      refresh();
      close();
    });
  }
  return <Modal title={room ? "Изменить пространство" : "Новое пространство"} close={close}>
    <form className="co-form" onSubmit={save}>
      <label>Название<input className="co-field" name="name" required maxLength={80}
        defaultValue={room?.name} placeholder="Математика" autoFocus /></label>
      <label>Учебная цель<textarea className="co-field" name="goal" rows={3}
        defaultValue={room?.goal} placeholder="Разбираем уравнения" maxLength={200} required /></label>
      <div className="co-form-row co-space-options">
        <label>Категория
          <select className="co-field" name="category" defaultValue={room ? categoryOf(room) : "other"}>
            {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>Формат занятий
          <select className="co-field" name="format" defaultValue={room?.format ?? "quiet"}>
            {Object.entries(formats).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="co-form-row">
        <label>Всего мест ({MIN_CAPACITY}–{MAX_CAPACITY})
          <input className="co-field" name="capacity" type="number" required
            min={Math.max(MIN_CAPACITY, room?.memberCount ?? 0)} max={MAX_CAPACITY}
            defaultValue={room ? capacityOf(room) : 10} /></label>
        <label>Фокус, мин<input className="co-field" name="focusMinutes" type="number" required
          min={FOCUS_MIN_SECONDS / 60} max={FOCUS_MAX_SECONDS / 60} defaultValue={room?.focusMinutes ?? 25} /></label>
      </div>
      {!room && <fieldset>
        <legend>Доступ</legend>
        <label><input type="radio" name="type" value="closed" defaultChecked /> Закрытое · по приглашению друга</label>
        <label><input type="radio" name="type" value="open" /> Открытое · доступно в каталоге</label>
      </fieldset>}
      {error && <div role="alert" className="co-notice">{error}</div>}
      <button className="co-btn primary" disabled={busy}>{room ? "Сохранить" : "Создать"}</button>
    </form>
  </Modal>;
}

export function Access({ room }: { room: RoomInfo }) {
  return <span className="co-access">{room.closed
    ? <><LockKeyhole size={13} />Закрытое</>
    : <><Globe2 size={13} />Открытое</>}</span>;
}

export function RoomCard({ room }: { room: RoomInfo }) {
  const navigate = useNavigate();
  const { run, busy } = useAction();

  function respond(join: boolean) {
    void run(async () => {
      const path = "/spaces/" + room.id;
      if (join) {
        await change(path + "/join");
        refresh("space/" + room.id);
        navigate(roomPath(room.id));
      } else {
        await change(path + "/invitation", "DELETE");
      }
      refresh();
    });
  }

  return <article className="co-box co-room-card">
    <div className="co-between">
      <Access room={room} />
      <span className="co-muted"><UsersRound size={15} /> {room.memberCount}/{capacityOf(room)}</span>
    </div>
    <h3><Link to={roomPath(room.id)}>{room.name}</Link></h3>
    <small>{categories[categoryOf(room)]}</small>
    <OccupancyBar room={room} />
    <p>{room.goal}</p>
    {room.invitedBy && <small>Приглашение от {room.invitedBy}</small>}
    <div className="co-actions">
      {room.joined ? <Link className="co-text" to={roomPath(room.id)}>Открыть <ArrowRight size={16} /></Link>
        : <button className="co-btn" disabled={busy || isFull(room)} onClick={() => respond(true)}>
            {isFull(room) ? "Нет мест" : "Вступить"}
          </button>}
      {room.invitedBy && <button className="co-text" disabled={busy}
        onClick={() => respond(false)}>Отклонить</button>}
    </div>
  </article>;
}

function RoomCards({ rooms }: { rooms: RoomInfo[] }) {
  return <div className="co-cards">
    {rooms.map(room => <RoomCard key={room.id} room={room} />)}
  </div>;
}

function MySpaces({ rooms }: { rooms: RoomInfo[] }) {
  const joined = rooms.filter(room => room.joined);
  const invites = rooms.filter(room => !room.joined);
  return <>
    {invites.length > 0 && <section><h2>Приглашения</h2><RoomCards rooms={invites} /></section>}
    <section>
      {invites.length > 0 && joined.length > 0 && <h2>Вы участвуете</h2>}
      {joined.length ? <RoomCards rooms={joined} /> : <div className="co-empty">
        <UsersRound size={34} strokeWidth={1.6} />
        <div><strong>Соберите свою учебную группу</strong>
          <p>Создайте пространство для друзей или <Link className="co-text" to={communityPath}>найдите открытое</Link>.</p>
        </div>
      </div>}
    </section>
  </>;
}

export default function Spaces({ rooms }: { rooms?: RoomInfo[] }) {
  const [creating, setCreating] = useState(false);
  return <div className={rooms ? "co-directory" : "co-directory co-catalog"}>
    <div className="co-between">
      <h1>{rooms ? "Мои пространства" : "Коворкинг"}</h1>
      <button className="co-btn primary" aria-label="Создать пространство" onClick={() => setCreating(true)}><Plus size={18} />Создать</button>
    </div>
    {rooms ? <MySpaces rooms={rooms} /> : <Catalog />}
    {creating && <SpaceForm close={() => setCreating(false)} />}
  </div>;
}
