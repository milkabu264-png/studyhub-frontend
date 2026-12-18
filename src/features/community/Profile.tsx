import { USE_LOCAL_DATA } from "../../services/apiMode";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, UserPlus } from "lucide-react";
import { change, friendsPath, refresh, useAction, useResource, type Community, type Person } from "./community";
import Modal from "../../components/Modal/Modal";
import { Avatar, Retry } from "./Shared";

export function Username({ person }: { person: Person }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="co-text" onClick={() => setOpen(true)}>@{person.nickname}</button>
    {open && <Modal title="Карточка пользователя" close={() => setOpen(false)}>
      <Profile person={person} close={() => setOpen(false)} />
    </Modal>}
  </>;
}

function Profile({ person, close }: { person: Person; close: () => void }) {
  const fallback = "Не удалось открыть карточку пользователя. Попробуйте позже";
  const contacts = useResource<Community>("", "community", undefined, fallback);
  const user = useResource<Person>("/search?q=" + encodeURIComponent(person.nickname), "community", undefined, fallback);
  const error = user.error ?? contacts.error;
  if (error) return <Retry error={error} reload={() => { void user.reload(); void contacts.reload(); }} />;
  if (!contacts.data || !user.data) return <p>Открываем карточку…</p>;
  if (user.data.id !== person.id) return <p>Пользователь не найден</p>;
  return <FriendRow person={user.data} community={contacts.data} close={close} />;
}

export function FriendRow({ person, community, close }: {
  person: Person; community: Community; close?: () => void;
}) {
  const { busy, run, error } = useAction(true);
  const contact = community.contacts.find(c => c.id === person.id);
  const room = community.rooms.find(r => r.joined);
  const path = "/friends/" + person.id;
  const friend = contact?.state === "friend";
  const [removing, setRemoving] = useState(false);
  function act(endpoint: string, method: string, success: string) {
    void run(async () => {
      await change(endpoint, method);
      refresh();
      setRemoving(false);
    }, success);
  }
  return <div>
    <div className="co-person">
      <Avatar person={person} />
      <div className="co-person-name">
        {close ? <strong>@{person.nickname}</strong> : <Username person={person} />}
        <small>{person.name}</small>
      </div>
      <div className="co-actions">
        {person.id === community.me.id ? <span>Это вы</span> : !contact ?
          <button className="button button-primary" disabled={busy} onClick={() => act(path, "POST", "Запрос отправлен")}>
            <UserPlus size={16} />Добавить в друзья
          </button> :
          <>
            {friend && <>
              {close && <small>Уже у вас в друзьях</small>}
              {USE_LOCAL_DATA && <Link className="button" onClick={close} to={friendsPath + "/" + person.id}><MessageCircle size={16} />Написать</Link>}
              {room && <button className="button" disabled={busy} onClick={() =>
                act("/spaces/" + room.id + "/invite/" + person.id, "POST", "Приглашение отправлено")}>Пригласить</button>}
            </>}
            {contact.state === "sent" && <small>Запрос отправлен</small>}
            {contact.state === "received" && <button className="button button-primary" disabled={busy}
              onClick={() => act(path + "/accept", "POST", "Запрос принят")}>Принять запрос</button>}
            {friend && !removing ? <button className="co-text" onClick={() => setRemoving(true)}>Удалить из друзей</button> :
              <button className="co-text" disabled={busy} onClick={() =>
                act(path + "?accepted=" + friend, "DELETE", friend ? "Пользователь удалён из друзей" : "Запрос закрыт")}>
                {friend ? "Подтвердить удаление" : contact.state === "sent" ? "Отменить запрос" : "Отклонить"}
              </button>}
            {friend && removing && <button className="co-text" onClick={() => setRemoving(false)}>Отмена</button>}
          </>}
      </div>
    </div>
    {error && <p role="alert" className="co-notice">{error}</p>}
  </div>;
}
