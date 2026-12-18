import type { UserId } from "../../types/auth";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, MessageCircle, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import useToast from "../../components/Toast/useToast";
import { invitationsPath, linkPath, roomPath, useDirectory, useResource, type RoomDetails, type RoomInfo } from "./community";
import Chat from "./Chat";
import { Retry } from "./Shared";
import "./RoomChatPanel.css";

const ChatContext = createContext<{
  selected: string | null;
  select: (room: RoomInfo | null) => void;
} | null>(null);

export function RoomChatButton({ room }: { room: RoomInfo }) {
  const chat = useContext(ChatContext);
  if (!chat) return null;
  const active = chat.selected === room.id;
  return <button type="button" className="room-chat-toggle"
    title="Показать чат" aria-label={`Показать чат «${room.name}»`} aria-expanded={active}
    aria-controls={active ? "room-chat-panel" : undefined}
    onClick={() => chat.select(active ? null : room)}>
    <MessageCircle size={20} />
  </button>;
}

interface PanelProps {
  room: RoomInfo;
  userId: UserId;
  close: () => void;
}

function Panel({ room, userId, close }: PanelProps) {
  const { search } = useLocation();
  const panel = useRef<HTMLDialogElement>(null);
  const { data, error, reload } = useResource<RoomDetails>("/spaces/" + room.id + (room.access ?? ""), "space/" + room.id);
  const current = data?.room ?? room;
  const toast = useToast();
  const address = new URLSearchParams(room.access).get("address") || current.address;
  const destination = current.joined ? roomPath(current.id) : room.access?.startsWith("?invitation=")
    ? invitationsPath : address ? linkPath(address) : roomPath(current.id);
  useEffect(() => {
    if (error && !data) {
      toast(error, "info");
      close();
    }
  }, [close, data, error, toast]);

  useLayoutEffect(() => {
    const element = panel.current!;
    const narrow = window.matchMedia("(max-width: 780px), (min-width: 901px) and (max-width: 1010px)");
    function show() {
      element.close();
      if (narrow.matches) element.showModal();
      else element.show();
    }
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || narrow.matches || document.querySelector(":is(:modal, .room-preview, select:open)")) return;
      close();
    }
    show();
    narrow.addEventListener("change", show);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("keydown", dismiss);
      narrow.removeEventListener("change", show);
      element.close();
    };
  }, [close]);

  return <dialog id="room-chat-panel" ref={panel} className="co-box room-chat-panel"
    aria-label={`Чат комнаты «${current.name}»`} onCancel={close}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) close();
    }}>
    <div className="co-between">
      <span className="room-chat-label"><MessageCircle size={17} />Чат комнаты</span>
      <button className="co-icon" aria-label="Закрыть чат" onClick={close}><X size={19} /></button>
    </div>
    {error && <Retry error={error} reload={reload} />}
    {!data && !error && <p className="co-muted" role="status">Открываем чат…</p>}
    {data && <>
      <Chat space={current.id} userId={userId} title={current.name} readOnly member={current.joined} access={room.access} />
      <Link to={destination} state={{ search }} className="co-text">Открыть комнату <ArrowRight size={16} /></Link>
    </>}
  </dialog>;
}

export function RoomDirectory({ userId, children }: { userId: UserId; children: ReactNode }) {
  const [selected, select] = useState<RoomInfo | null>(null);
  const { data } = useDirectory();
  const close = useCallback(() => select(null), []);
  const room = selected?.access?.startsWith("?invitation=") &&
    !data.rooms.some(r => r.invitationId === selected.invitationId) ? null : selected;
  return <div className={room ? "room-directory with-chat" : "room-directory"}>
    <ChatContext.Provider value={{ selected: room?.id ?? null, select }}>
      {children}
    </ChatContext.Provider>
    {room && <Panel key={room.id} room={room} userId={userId} close={close} />}
  </div>;
}
