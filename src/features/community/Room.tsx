import Modal from "../../components/Modal/Modal";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Link2, LogOut, Pencil, UserPlus, UserRoundMinus } from "lucide-react";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import useToast from "../../components/Toast/useToast";
import HomePage from "../../pages/HomePage/HomePage";
import FocusPanel from "../focus/FocusPanel";
import { formatClock } from "../focus/focusUtils";
import { change, communityPath, friendsPath, refresh, roomPath, useAction, useResource,
  type Community, type Participant, type RoomDetails } from "./community";
import { Avatar, OccupancyBar, Retry } from "./Shared";
import { Access, JoinRoomCard, SpaceForm } from "./Spaces";
import Chat from "./Chat";
import { capacityOf, categories, categoryOf, formats, isFull } from "./spaceOptions";

function TimerStatus({ member, now }: { member: Participant; now: number }) {
  const running = member.runningSince !== null;
  const elapsed = (member.focusedMs ?? 0) + (member.runningSince ? Math.max(0, now - Date.parse(member.runningSince)) : 0);
  if (!member.plannedSeconds || elapsed >= member.plannedSeconds * 1000)
    return <span className="co-status">Не в фокусе</span>;
  return <>
    <span className={"co-status " + (running ? "running" : "paused")}>{running ? "В фокусе" : "На паузе"}</span>
    <span className="co-elapsed">{formatClock(Math.floor(elapsed / 1000) * 1000)}</span>
  </>;
}

function Participants({ data, received, me }: { data: RoomDetails; received: number; me: number }) {
  const { members, room, excluded } = data;
  const admin = me === room.adminId;
  const [now, setNow] = useState(Date.now);
  const confirm = useConfirm();
  const { busy, run } = useAction();
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const serverNow = Date.parse(data.serverTime) + Math.max(0, now - received);
  function moderate(peer: number, exclude: boolean) {
    void run(async () => {
      if (exclude && !await confirm({
        title: "Исключить участника?", text: "Он сможет вернуться, когда вы разрешите вход.",
        danger: true, confirmText: "Исключить",
      })) return;
      await change("/spaces/" + room.id + (exclude ? "/members/" : "/excluded/") + peer, "DELETE");
      refresh("space/" + room.id);
    });
  }
  return <section>
    <h2>Участники <span className="co-count">{members.length}</span></h2>
    <div className="co-members">
      {members.map(member => <article className="co-member" key={member.id}>
        <Avatar person={member} />
        <div>
          <strong>{member.nickname}</strong>
          {(member.id === me || member.id === room.adminId) && <small>
            {[member.id === me && "Вы", member.id === room.adminId && "Админ"].filter(Boolean).join(" · ")}
          </small>}
          <TimerStatus member={member} now={serverNow} />
        </div>
        {admin && member.id !== me && <button className="co-icon co-kick" disabled={busy}
          aria-label={"Исключить " + member.nickname} title="Исключить участника" onClick={() => moderate(member.id, true)}>
          <UserRoundMinus size={15} />
        </button>}
      </article>)}
    </div>
    {admin && excluded.length > 0 && <details className="co-bans">
      <summary>Исключённые участники · {excluded.length}</summary>
      {excluded.map(person => <div key={person.id} className="co-between">
        {person.nickname}<button className="co-text" disabled={busy} onClick={() => moderate(person.id, false)}>Разрешить вход</button>
      </div>)}
    </details>}
  </section>;
}

function OpenRoom({ community, data, received }: { community: Community; data: RoomDetails; received: number }) {
  const { room, members, invited } = data;
  const { me, contacts } = community;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { run, busy } = useAction();
  const [modal, setModal] = useState<"edit" | "invite" | "link" | null>(null);
  const inviteAction = useAction(true);
  const url = window.location.origin + roomPath(room.id);
  const choices = contacts.filter(c => c.state === "friend" && !members.some(m => m.id === c.id));

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast("Ссылка скопирована");
    } catch {
      setModal("link");
    }
  }

  function leave() {
    void run(async () => {
      const transfer = me.id === room.adminId && members.length > 1 ? " Новый админ — " + members[1].nickname + "." : "";
      if (!await confirm({
        title: "Покинуть пространство?",
        text: members.length === 1 ? "Вы последний участник. Комната и её чат будут удалены, время фокуса сохранится." :
          "Ваш фокус в комнате завершится." + transfer,
        danger: true, confirmText: "Выйти из комнаты",
      })) return;
      await change("/spaces/" + room.id + "/members/" + me.id, "DELETE");
      window.dispatchEvent(new Event("studyhub:sync-focus"));
      refresh();
      navigate(communityPath, { replace: true });
    });
  }

  return <div className="co-room">
    <aside className="co-room-chat co-box">
      <Chat key={room.id} space={room.id} userId={me.id} title="Чат комнаты" />
    </aside>
    <div className="co-middle">
      <div className="co-room-title">
        <Link className="co-icon" title="Все пространства" aria-label="Все пространства" to={communityPath}><ArrowLeft size={18} /></Link>
        <h1>{room.name}</h1>
        <Access room={room} />
      </div>
      <div className="co-between co-room-meta">
        <small>{categories[categoryOf(room)]}{room.format && ` · ${formats[room.format]}`}</small>
        <strong>{room.memberCount}/{capacityOf(room)}</strong>
      </div>
      <OccupancyBar room={room} />
      <p className="co-goal">{room.goal}</p>
      <div className="co-actions">
        <button className="button" disabled={isFull(room)} onClick={() => setModal("invite")}>
          <UserPlus size={16} />{isFull(room) ? "Нет мест" : "Пригласить"}
        </button>
        <button className="co-text" onClick={() => void copy()}><Link2 size={16} />Скопировать ссылку</button>
        {room.adminId === me.id && <button className="co-icon" aria-label="Изменить пространство" title="Изменить пространство"
          onClick={() => setModal("edit")}><Pencil size={16} /></button>}
        <button className="co-icon" disabled={busy} aria-label="Покинуть пространство" title="Покинуть пространство" onClick={leave}><LogOut size={17} /></button>
      </div>
      <section className="co-box co-timer">
        <h2>Мой фокус в комнате</h2>
        <FocusPanel key={room.focusMinutes} spaceId={room.id} initialMinutes={room.focusMinutes} />
      </section>
      <Participants data={data} received={received} me={me.id} />
    </div>
    <HomePage compact />
    {modal === "edit" && <SpaceForm room={room} close={() => setModal(null)} />}
    {modal === "link" && <Modal title="Ссылка на комнату" close={() => setModal(null)}>
      <input className="co-field" autoFocus aria-label="Ссылка" onFocus={event => event.target.select()} readOnly value={url} />
    </Modal>}
    {modal === "invite" && <Modal title="Пригласить друзей" close={() => setModal(null)}>
      {room.closed && <p className="co-muted">Войти смогут друзья, которые примут приглашение.</p>}
      {choices.map(friend => <div className="co-person" key={friend.id}>
        <Avatar person={friend} /><strong className="co-person-name">{friend.nickname}</strong>
        <button className="button" disabled={inviteAction.busy || invited.includes(friend.id)}
          onClick={() => void inviteAction.run(async () => {
            await change("/spaces/" + room.id + "/invite/" + friend.id);
            refresh("space/" + room.id);
            setModal(null);
          }, "Приглашение отправлено")}>
          {invited.includes(friend.id) ? "Приглашён" : "Пригласить"}
        </button>
      </div>)}
      {!choices.length && <Link className="co-text" to={friendsPath}>Найти друзей <ArrowRight size={16} /></Link>}
      {inviteAction.error && <p className="co-notice" role="alert">{inviteAction.error}</p>}
    </Modal>}
  </div>;
}

export default function Room({ community }: { community: Community }) {
  const id = useParams().id?.toLowerCase();
  const navigate = useNavigate();
  const toast = useToast();
  useEffect(() => {
    const topic = "studyhub:membership-ended/" + id;
    function onExit() {
      toast("Вы больше не состоите в этом пространстве");
      navigate(communityPath, { replace: true });
    }
    window.addEventListener(topic, onExit);
    return () => window.removeEventListener(topic, onExit);
  }, [id, navigate, toast]);
  const { data, received, error, reload } = useResource<RoomDetails>("/spaces/" + id, "space/" + id);
  if (!data) return <div className="co-directory">
    {error ? <Retry error={error} reload={reload} /> : <p>Открываем пространство…</p>}
    {error && <Link to={communityPath} className="co-text"><ArrowLeft size={16} />Все пространства</Link>}
  </div>;
  if (!data.room.joined) return <div className="co-visit">
    <div className="co-directory co-catalog">
      <Link to={communityPath} className="co-text"><ArrowLeft size={16} />Назад к поиску</Link>
      <h1>Просмотр комнаты</h1>
      <JoinRoomCard room={data.room} />
      <Participants data={data} received={received} me={community.me.id} />
    </div>
    <aside className="co-box co-room-chat">
      <Chat key={id} space={data.room.id} userId={community.me.id} title="Чат комнаты" readOnly />
    </aside>
  </div>;
  return <>
    {error && <Retry error={error} reload={reload} />}
    <OpenRoom key={id} community={community} data={data} received={received} />
  </>;
}
