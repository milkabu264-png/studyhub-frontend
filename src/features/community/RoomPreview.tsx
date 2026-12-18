import { useEffect, useRef, useState, type ReactNode } from "react";
import { Crown, UsersRound } from "lucide-react";
import { useResource, useRoomClock, type RoomDetails, type RoomInfo } from "./community";
import { TimerStatus } from "./RoomFocus";
import { Avatar } from "./Shared";
import { capacityOf } from "./spaceOptions";
import "./RoomPreview.css";

const PREVIEW_DELAY = 650;

function Roster({ data, received }: { data: RoomDetails; received: number }) {
  const now = useRoomClock(data.serverTime, received);
  if (!data.members.length) {
    return <small>{data.room.memberCount ? "Список участников недоступен" : "Пока нет участников"}</small>;
  }
  return <ul className="preview-roster">
    {data.members.map(member => <li key={member.id}>
      <Avatar person={member} />
      <div>
        <strong>@{member.nickname}</strong>
        {member.id === data.room.adminId && <Crown size={14} aria-label="Владелец" />}
      </div>
      <TimerStatus member={member} now={now} />
    </li>)}
  </ul>;
}

function PreviewContent({ room }: { room: RoomInfo }) {
  const { data, received, error } = useResource<RoomDetails>("/spaces/" + room.id + (room.access ?? ""), "space/" + room.id);
  const current = data?.room ?? room;
  return <section className="room-preview" aria-label="Предпросмотр комнаты">
    <div className="preview-heading">
      <h3>{current.name}</h3>
      <strong><UsersRound size={16} />{current.memberCount}/{capacityOf(current)}</strong>
    </div>
    {current.goal && <p>{current.goal}</p>}
    {error && <small role="alert">{error}</small>}
    {!data && !error && <small role="status">Загружаем участников…</small>}
    {data && <Roster data={data} received={received} />}
  </section>;
}

export default function RoomPreview({ room, children }: { room: RoomInfo; children: ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const [placement, setPlacement] = useState<"above" | "below" | null>(null);

  function show() {
    const node = container.current;
    if (!node || node.querySelector("button:hover")) return;
    const rect = node.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    const above = below < 340 && rect.top > below;
    node.style.setProperty("--preview-space", Math.max(100, (above ? rect.top : below) - 24) + "px");
    setPlacement(above ? "above" : "below");
  }

  function hide() {
    window.clearTimeout(timer.current);
    setPlacement(null);
  }

  function schedule(touch = false) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      held.current = touch;
      show();
    }, PREVIEW_DELAY);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!placement) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") hide();
    }
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) hide();
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", hide);
    };
  }, [placement]);

  return <div ref={container} className="preview-anchor"
    onPointerEnter={event => { if (event.pointerType === "mouse") schedule(); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") hide(); }}
    onPointerOver={event => {
      if ((event.target as Element).closest("button")) hide();
      else if (event.pointerType === "mouse" && event.relatedTarget instanceof Element && event.relatedTarget.closest("button")) schedule();
    }}
    onPointerDown={event => {
      held.current = false;
      if (event.pointerType === "touch" && !(event.target as Element).closest("button")) schedule(true);
    }}
    onPointerUp={() => window.clearTimeout(timer.current)}
    onPointerCancel={hide}
    onContextMenu={event => { if ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "touch") event.preventDefault(); }}
    onClickCapture={event => {
      if (held.current) {
        event.preventDefault();
        event.stopPropagation();
        held.current = false;
      }
    }}
    onFocus={event => { if (event.target.matches("a:focus-visible")) schedule(); }}
    onBlur={hide}
    onClick={hide}>
    {children}
    {placement && <div className={"preview-position " + placement}>
      <PreviewContent room={room} />
    </div>}
  </div>;
}
