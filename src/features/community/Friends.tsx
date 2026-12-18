import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { get, useAction, type Community, type Contact, type Person } from "./community";
import { FriendRow } from "./Profile";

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
  const friends = contacts.filter(c => c.state === "friend");
  const received = contacts.filter(c => c.state === "received");
  const sent = contacts.filter(c => c.state === "sent");

  function section(title: string, people: Contact[]) {
    return <section className="co-box">
      <h2>{title} <span className="co-count">{people.length}</span></h2>
      {!people.length && <p className="co-muted">У вас пока нет друзей. Найдите пользователя по юзернейму и отправьте запрос.</p>}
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
