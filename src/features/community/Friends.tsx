import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MessageCircle, Pencil, Search, UserPlus } from "lucide-react";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import { change, friendsPath, get, refresh, useAction, type Community, type Contact, type Person } from "./community";
import { Avatar, Modal, Tabs } from "./Shared";
import Chat from "./Chat";

function FriendRow({ person, contact, me }: { person: Person; contact?: Contact; me: number }) {
  const confirm = useConfirm();
  const { busy, run } = useAction();
  const path = "/friends/" + person.id;
  const friend = contact?.state === "friend";
  function act(endpoint: string, method: string, success: string) {
    void run(async () => {
      await change(endpoint, method);
      refresh();
    }, success);
  }
  async function remove() {
    if (friend && !await confirm({
      title: "Удалить из друзей?", text: "Личный чат станет недоступен до восстановления дружбы.",
      confirmText: "Удалить", danger: true,
    })) return;
    act(path + "?accepted=" + friend, "DELETE", friend ? "Пользователь удалён из друзей" : "Заявка закрыта");
  }

  return <div className="co-person">
    <Avatar person={person} />
    <div className="co-person-name"><strong>{person.nickname}</strong><small>ID {person.id}</small></div>
    <div className="co-actions">
      {person.id === me ? <span>Это вы</span> : !contact ?
        <button className="co-btn primary" disabled={busy} onClick={() => act(path, "POST", "Заявка отправлена")}>
          <UserPlus size={16} /> Добавить в друзья
        </button> :
        <>
          {friend && <Link className="co-btn" to={friendsPath + "/" + person.id}><MessageCircle size={16} />Написать</Link>}
          {contact.state === "received" && <button className="co-btn primary" disabled={busy}
            onClick={() => act(path + "/accept", "POST", "Заявка принята")}>Принять</button>}
          <button className="co-text" disabled={busy} onClick={() => void remove()}>
            {friend ? "Удалить" : contact.state === "sent" ? "Отозвать" : "Отклонить"}
          </button>
        </>}
    </div>
  </div>;
}

function FriendSearch({ me, contacts }: Community) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Person>();
  const { run, busy } = useAction();
  function find(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      setResult(await get<Person>("/search?q=" + encodeURIComponent(query.trim())));
    });
  }
  return <section className="co-box">
    <h2>Найти друга</h2>
    <form className="co-search" onSubmit={find}>
      <input className="co-field" placeholder="Точный ник или ID" aria-label="Ник или ID" required maxLength={25}
        readOnly={busy} value={query} onChange={event => { setQuery(event.target.value); setResult(undefined); }} />
      <button className="co-btn primary" disabled={busy || !query.trim()}><Search size={16} />Найти</button>
    </form>
    {result && <FriendRow person={result} contact={contacts.find(c => c.id === result.id)} me={me.id} />}
  </section>;
}

export default function Friends({ community }: { community: Community }) {
  const { me, contacts } = community;
  const { peer } = useParams();
  const { run, busy, error } = useAction(true);
  const [editing, setEditing] = useState(false);
  const friends = contacts.filter(c => c.state === "friend");
  const received = contacts.filter(c => c.state === "received");
  const sent = contacts.filter(c => c.state === "sent");
  const current = friends.find(c => String(c.id) === peer);

  if (peer) return <div className="co-direct">
    <aside className="co-box">
      <Tabs friends requests={received.length} />
      <Link to={friendsPath} className="co-text"><ArrowLeft size={16} />Все друзья</Link>
      <h2>Диалоги</h2>
      {friends.map(friend => <Link className={"co-contact" + (current === friend ? " current" : "")}
        to={friendsPath + "/" + friend.id} key={friend.id}><Avatar person={friend} />{friend.nickname}</Link>)}
    </aside>
    <div className="co-box">
      {current ? <Chat key={peer} userId={me.id} peer={current.id} title={current.nickname} /> :
        <p>Личная переписка доступна после принятия заявки в друзья.</p>}
    </div>
  </div>;

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nickname = new FormData(event.currentTarget).get("nickname");
    void run(async () => {
      await change("/nickname", "PUT", { nickname });
      refresh();
      setEditing(false);
    }, "Ник сохранён");
  }
  function section(title: string, people: Contact[]) {
    return <section className="co-box">
      <h2>{title} <span className="co-count">{people.length}</span></h2>
      {!people.length && <p className="co-muted">Найдите друга по нику или ID, чтобы начать переписку.</p>}
      {people.map(person => <FriendRow key={person.id} person={person} contact={person} me={me.id} />)}
    </section>;
  }
  return <div className="co-directory">
    <Tabs friends requests={received.length} />
    <div className="co-between">
      <h1>Друзья</h1>
      <button className="co-btn" onClick={() => setEditing(true)}><Pencil size={15} />{me.nickname} · ID {me.id}</button>
    </div>
    <FriendSearch {...community} />
    {received.length > 0 && section("Входящие заявки", received)}
    {section("Мои друзья", friends)}
    {sent.length > 0 && section("Отправленные заявки", sent)}
    {editing && <Modal title="Мой ник" close={() => setEditing(false)}>
      <form className="co-form" onSubmit={rename}>
        <label>Ник<input className="co-field" name="nickname" autoFocus defaultValue={me.nickname} required minLength={3} maxLength={24} /></label>
        <small>От 3 до 24 символов. Начните с буквы, затем используйте буквы, цифры и знак _.</small>
        {error && <p role="alert" className="co-notice">{error}</p>}
        <button className="co-btn primary" disabled={busy}>Сохранить</button>
      </form>
    </Modal>}
  </div>;
}
