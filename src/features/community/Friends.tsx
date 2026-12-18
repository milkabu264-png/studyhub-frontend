import { USE_LOCAL_DATA } from "../../services/apiMode";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { friendsPath, get, useAction, type Community, type Contact, type Person } from "./community";
import { Avatar } from "./Shared";
import { FriendRow } from "./Profile";
import Chat from "./Chat";

function FriendSearch(community: Community) {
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
      <input className="co-field" placeholder="Введите точный юзернейм" aria-label="Введите точный юзернейм" required maxLength={31}
        readOnly={busy} value={query} onChange={event => { setQuery(event.target.value); setResult(undefined); }} />
      <button className="button button-primary" disabled={busy || !query.trim()}><Search size={16} />Найти</button>
    </form>
    {result && <FriendRow person={result} community={community} />}
  </section>;
}

export default function Friends({ community }: { community: Community }) {
  const { me, contacts } = community;
  const { peer } = useParams();
  const friends = contacts.filter(c => c.state === "friend");
  const received = contacts.filter(c => c.state === "received");
  const sent = contacts.filter(c => c.state === "sent");
  const current = friends.find(c => String(c.id) === peer);

  if (peer && !USE_LOCAL_DATA) return <p>Личные сообщения доступны в локальном режиме. <Link to={friendsPath}>Все друзья</Link></p>;

  if (peer) return <div className="co-direct">
    <aside className="co-box">
      <Link to={friendsPath} className="co-text"><ArrowLeft size={16} />Все друзья</Link>
      <h2>Диалоги</h2>
      {friends.map(friend => <Link className={"co-contact" + (current === friend ? " current" : "")}
        to={friendsPath + "/" + friend.id} key={friend.id}><Avatar person={friend} />@{friend.nickname}</Link>)}
    </aside>
    <div className="co-box">
      {current ? <Chat key={peer} userId={me.id} peer={current.id} title={"@" + current.nickname} /> :
        <p>Личная переписка доступна после принятия заявки в друзья.</p>}
    </div>
  </div>;

  function section(title: string, people: Contact[]) {
    return <section className="co-box">
      <h2>{title} <span className="co-count">{people.length}</span></h2>
      {!people.length && <p className="co-muted">Найдите друга по юзернейму, чтобы начать переписку.</p>}
      {people.map(person => <FriendRow key={person.id} person={person} community={community} />)}
    </section>;
  }
  return <div className="co-directory">
    <div className="co-between">
      <h1>Друзья</h1>
      <Link to="/settings" className="button">@{me.nickname}</Link>
    </div>
    <FriendSearch {...community} />
    {received.length > 0 && section("Входящие запросы", received)}
    {section("Мои друзья", friends)}
    {sent.length > 0 && section("Отправленные запросы", sent)}
  </div>;
}
