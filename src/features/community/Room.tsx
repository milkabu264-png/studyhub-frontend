import { USE_LOCAL_DATA } from "../../services/apiMode";
import type { UserId } from "../../types/auth";
import Modal from "../../components/Modal/Modal";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Link2, LogOut, Pencil, UserPlus, UserRoundMinus } from "lucide-react";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import useToast from "../../components/Toast/useToast";
import HomePage from "../../pages/HomePage/HomePage";
import FocusPanel from "../focus/FocusPanel";
import { TimerStatus } from "./RoomFocus";
import { change, communityPath, friendsPath, refresh, inviteAccess, linkPath, useAction, useResource, useRoomClock,
  type Community, type RoomDetails } from "./community";
import { Avatar, OccupancyBar, Retry } from "./Shared";
import { Access, JoinRoomCard } from "./Spaces";
import SpaceForm from "./SpaceForm";
import { Username } from "./Profile";
import useFocus from "../focus/useFocus";
import Chat from "./Chat";
import { capacityOf } from "./spaceOptions";
import { roomCategories } from "./roomCategories";

function Participants({ data, received, me }: { data: RoomDetails; received: number; me: UserId }) {
  const { members, room } = data;
  const admin = me === room.adminId;
  const serverNow = useRoomClock(data.serverTime, received);
  const confirm = useConfirm();
  const { busy, run } = useAction();
  function moderate(peer: UserId, nickname: string, exclude: boolean) {
    void run(async () => {
      if (!await confirm(exclude ? {
        title: `Исключить @${nickname} из комнаты?`,
        text: "Пользователь больше не сможет присоединиться к этой комнате, даже по ссылке или приглашению." +
          (room.closed ? "" : " Комната больше не будет отображаться у пользователя в каталоге и поиске."),
        danger: true, confirmText: "Исключить",
      } : {
        title: `Передать владение комнатой @${nickname}?`, text: "Вы останетесь участником комнаты.", confirmText: "Передать",
      })) return;
      await change("/spaces/" + room.id + (exclude ? "/members/" : "/owner/") + peer, exclude ? "DELETE" : "PUT");
      refresh("*");
    });
  }
  return <section>
    <h2>Участники <span className="co-count">{members.length}</span></h2>
    <div className="co-members">
      {members.map(member => <article className="co-member" key={member.id}>
        <Avatar person={member} />
        <div>
          <Username person={member} />
          {admin && member.id !== me && <button className="co-text" disabled={busy}
            onClick={() => moderate(member.id, member.nickname, false)}>Передать владение</button>}
          {(member.id === me || member.id === room.adminId) && <small>
            {[member.id === me && "Вы", member.id === room.adminId && "Владелец"].filter(Boolean).join(" · ")}
          </small>}
          <TimerStatus member={member} now={serverNow} />
        </div>
        {admin && member.id !== me && <button className="co-icon co-kick" disabled={busy}
          aria-label={"Исключить " + member.nickname} title="Исключить участника" onClick={() => moderate(member.id, member.nickname, true)}>
          <UserRoundMinus size={15} />
        </button>}
      </article>)}
    </div>
  </section>;
}

function OpenRoom({ community, data, received }: { community: Community; data: RoomDetails; received: number }) {
  const { state } = useLocation();
  const { room, members, invited } = data;
  const { me, contacts } = community;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { run, busy } = useAction(false, "Не удалось покинуть комнату. Попробуйте позже");
  const [modal, setModal] = useState<"edit" | "invite" | "link" | null>(null);
  const inviteAction = useAction(true, "Не удалось отправить приглашение. Попробуйте позже");
  const focus = useFocus();
  const url = room.link ?? window.location.origin + linkPath(room.address);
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
      const active = focus.spaceId === room.id;
      if (!await confirm({
        title: "Покинуть комнату?",
        text: active ? "Фокус в комнате прервётся. Время без учёта пауз будет учтено в вашей личной статистике." : undefined,
        cancelText: "Остаться", confirmText: active ? "Завершить фокус и выйти" : "Выйти",
      })) return;
      await change("/spaces/" + room.id + (USE_LOCAL_DATA ? "/members/" + me.id : "/leave"), USE_LOCAL_DATA ? "DELETE" : "POST");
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
        <Link className="co-icon" title="Все комнаты" aria-label="Все комнаты" to={{ pathname: communityPath, search: state?.search }}><ArrowLeft size={18} /></Link>
        <h1>{room.name}</h1>
        <Access room={room} />
      </div>
      <div className="co-between co-room-meta">
        <small>{roomCategories[room.category]}</small>
        <strong>{room.memberCount}/{capacityOf(room)}</strong>
      </div>
      <OccupancyBar room={room} />
      <p className="co-goal">{room.goal}</p>
      <div className="co-actions">
        <button className="button" onClick={() => setModal("invite")}>
          <UserPlus size={16} />Пригласить
        </button>
        <button className="co-text" onClick={() => void copy()}><Link2 size={16} />Скопировать ссылку</button>
        {room.adminId === me.id && <button className="co-icon" aria-label="Настройки комнаты" title="Настройки комнаты"
          onClick={() => setModal("edit")}><Pencil size={16} /></button>}
        <button className="co-icon" disabled={busy} aria-label="Покинуть комнату" title="Покинуть комнату" onClick={leave}><LogOut size={17} /></button>
      </div>
      <section className="co-box co-timer">
        <h2>Мой фокус</h2>
        <FocusPanel spaceId={room.id} />
      </section>
      <Participants data={data} received={received} me={me.id} />
    </div>
    <HomePage compact />
    {modal === "edit" && <SpaceForm room={room} close={() => setModal(null)} />}
    {modal === "link" && <Modal title="Ссылка на комнату" close={() => setModal(null)}>
      <input className="co-field" autoFocus aria-label="Ссылка" onFocus={event => event.target.select()} readOnly value={url} />
    </Modal>}
    {modal === "invite" && <Modal title="Пригласить друзей" close={() => setModal(null)}>
      {room.closed && <p className="co-muted">Войти можно по ссылке или приглашению.</p>}
      {choices.map(friend => <div className="co-person" key={friend.id}>
        <Avatar person={friend} /><strong className="co-person-name">@{friend.nickname}</strong>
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
  const { state } = useLocation();
  const id = useParams().id?.toLowerCase();
  const navigate = useNavigate();
  const toast = useToast();
  useEffect(() => {
    const topic = "studyhub:membership-ended/" + id;
    function onExit(event: Event) {
      if ((event as CustomEvent).detail?.excluded !== false) toast("Владелец исключил вас из комнаты");
      navigate(communityPath, { replace: true });
    }
    window.addEventListener(topic, onExit);
    return () => window.removeEventListener(topic, onExit);
  }, [id, navigate, toast]);
  const { data, received, error, reload } = useResource<RoomDetails>("/spaces/" + id, "space/" + id);
  useEffect(() => {
    if (error === "Владелец исключил вас из комнаты" || error === "Комната завершила работу") {
      toast(error, "error");
      navigate(communityPath, { replace: true });
    }
  }, [error, navigate, toast]);
  if (!data) return <div className="co-directory">
    {error ? <Retry error={error} reload={reload} /> : <p>Открываем комнату…</p>}
    {error && <Link to={communityPath} className="co-text"><ArrowLeft size={16} />Все комнаты</Link>}
  </div>;
  const access = data.room.invitationId ? inviteAccess(data.room) : undefined;
  if (!data.room.joined) return <div className="co-visit">
    <div className="co-directory co-catalog">
      <Link to={{ pathname: communityPath, search: state?.search }} className="co-text"><ArrowLeft size={16} />Назад к поиску</Link>
      <h1>Просмотр комнаты</h1>
      <JoinRoomCard room={{ ...data.room, access }} />
      <Participants data={data} received={received} me={community.me.id} />
    </div>
    <aside className="co-box co-room-chat">
      <Chat key={id} space={data.room.id} userId={community.me.id} title="Чат комнаты" readOnly access={access} />
    </aside>
  </div>;
  return <>
    {error && <Retry error={error} reload={reload} />}
    <OpenRoom key={id} community={community} data={data} received={received} />
  </>;
}
