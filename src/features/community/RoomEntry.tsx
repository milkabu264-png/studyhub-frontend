import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Modal from "../../components/Modal/Modal";
import useToast from "../../components/Toast/useToast";
import { change, entered, inviteAccess, linkPath, refresh, roomPath, useAction,
  useDirectory, useRoomClock, type RoomInfo } from "./community";
import { isFull } from "./spaceOptions";
import { TransitionText } from "./SpaceForm";

export function InvitationActions({ room }: { room: RoomInfo }) {
  const { data, received } = useDirectory();
  const now = useRoomClock(data.serverTime, received);
  const seconds = Math.max(0, Math.ceil((Date.parse(room.expiresAt!) - now) / 1000));
  const { run, busy } = useAction();
  return <div className="co-between">
    <strong>@{room.invitedBy} приглашает вас в комнату</strong>
    <div className="co-actions">
      <time role="timer">{[Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":")}</time>
      <button className="co-text" disabled={busy} onClick={() => void run(async () => {
        await change("/spaces/" + room.id + "/invitation" + inviteAccess(room), "DELETE");
        refresh("*");
      })}>Отклонить</button>
    </div>
  </div>;
}

export default function RoomEntry({ room, search }: { room: RoomInfo; search?: string }) {
  const { data } = useDirectory();
  const current = data.rooms.find(r => r.joined);
  const [previousId, setPreviousId] = useState<string | null>(null);
  const { busy, run } = useAction();
  const toast = useToast();
  const navigate = useNavigate();
  const address = new URLSearchParams(room.access).get("address") || room.address;
  const target = !address || room.joined || room.access?.startsWith("?invitation=") ? roomPath(room.id) : linkPath(address);

  function join() {
    setPreviousId(null);
    void run(async () => {
      await change("/spaces/" + room.id + "/join" + (room.access ?? ""), "POST", { previousId, previousMembershipId: previousId === current?.id ? current.membershipId : undefined });
      navigate(entered(room.id), { state: { search } });
    });
  }

  return <>
    <h3><Link className="catalog-open" state={{ search }} to={target} onClick={event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || room.joined) return;
      event.preventDefault();
      if (busy) return;
      if (isFull(room)) toast("В комнате нет свободных мест", "error");
      else if (current) setPreviousId(current.id);
      else join();
    }}>{room.name}</Link></h3>
    {previousId && <Modal title="Переход в комнату" close={() => setPreviousId(null)}>
      <TransitionText name={room.name} />
      <div className="co-actions">
        <button className="button" onClick={() => setPreviousId(null)}>Остаться</button>
        <button className="button button-primary" disabled={busy} onClick={join}>Перейти</button>
      </div>
    </Modal>}
  </>;
}
