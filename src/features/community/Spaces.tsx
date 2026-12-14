import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Globe2, LockKeyhole, Plus, Search, UsersRound } from "lucide-react";
import { change, refresh, roomPath, useAction, useResource, type Community, type RoomInfo } from "./community";
import { Modal, Retry, Tabs } from "./Shared";

export function SpaceForm({ room, close }: { room?: RoomInfo; close: () => void }) {
  const { busy, run, error } = useAction(true);
  const navigate = useNavigate();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      name: form.get("name"), goal: form.get("goal"), closed: room?.closed ?? form.get("type") === "closed",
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
      <span className="co-muted"><UsersRound size={15} /> {room.memberCount}</span>
    </div>
    <h3><Link to={roomPath(room.id)}>{room.name}</Link></h3>
    <p>{room.goal}</p>
    {room.invitedBy && <small>Приглашение от {room.invitedBy}</small>}
    <div className="co-actions">
      {room.joined ? <Link className="co-text" to={roomPath(room.id)}>Открыть <ArrowRight size={16} /></Link>
        : <button className="co-btn" disabled={busy} onClick={() => respond(true)}>Вступить</button>}
      {room.invitedBy && <button className="co-text" disabled={busy}
        onClick={() => respond(false)}>Отклонить</button>}
    </div>
  </article>;
}

export default function Spaces({ community }: { community: Community }) {
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const catalog = useResource<RoomInfo[]>("/spaces?q=" + encodeURIComponent(query) + "&offset=" + offset, "community");
  const joined = community.rooms.filter(room => room.joined);
  const invites = community.rooms.filter(room => !room.joined);
  const cards = (rooms: RoomInfo[]) => <div className="co-cards">
    {rooms.map(room => <RoomCard key={room.id} room={room} />)}
  </div>;

  return <div className="co-directory">
    <Tabs requests={community.contacts.filter(c => c.state === "received").length} />
    <div className="co-between">
      <h1>Коворкинг</h1>
      <button className="co-btn primary" onClick={() => setCreating(true)}><Plus size={18} />Создать пространство</button>
    </div>
    {invites.length > 0 && <section><h2>Приглашения <span className="co-count">{invites.length}</span></h2>{cards(invites)}</section>}
    <section>
      <h2>Мои пространства</h2>
      {joined.length ? cards(joined) : <div className="co-empty">
        <UsersRound size={34} strokeWidth={1.6} />
        <div><strong>Соберите свою учебную группу</strong>
          <p>Создайте пространство для друзей или вступите в открытое из каталога.</p>
        </div>
      </div>}
    </section>
    <section>
      <h2>Каталог открытых пространств</h2>
      <form className="co-search" onSubmit={event => {
        event.preventDefault();
        setOffset(0);
        const value = String(new FormData(event.currentTarget).get("search") ?? "").trim();
        if (value === query && !offset) void catalog.reload();
        setQuery(value);
      }}>
        <input className="co-field" name="search" type="search" maxLength={200} aria-label="Поиск пространств" placeholder="Название или учебная цель" />
        <button className="co-btn" type="submit"><Search size={16} />Найти</button>
      </form>
      {catalog.error && <Retry error={catalog.error} reload={catalog.reload} />}
      {catalog.data && (catalog.data.length ? cards(catalog.data) :
        <p className="co-muted">{query || offset ? "Пространства не найдены" : "Открытых пространств пока нет"}</p>)}
      <div className="co-actions">
        {offset > 0 && <button className="co-btn" onClick={() => setOffset(offset - 30)}>Назад</button>}
        {catalog.data?.length === 30 && <button className="co-btn" onClick={() => setOffset(offset + 30)}>Далее</button>}
      </div>
    </section>
    {creating && <SpaceForm close={() => setCreating(false)} />}
  </div>;
}
