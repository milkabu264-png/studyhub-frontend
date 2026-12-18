import Modal from "../../components/Modal/Modal";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Globe2, LockKeyhole, Plus } from "lucide-react";
import { communityPath, inviteAccess, linkPath, useDirectory, useResource, type RoomInfo } from "./community";
import Catalog, { CatalogCard } from "./Catalog";
import { useParams } from "react-router-dom";
import useToast from "../../components/Toast/useToast";
import { Retry } from "./Shared";
import SpaceForm from "./SpaceForm";

export function Access({ room }: { room: RoomInfo }) {
  return <span className="co-access">{room.closed
    ? <><LockKeyhole size={13} />Приватная</>
    : <><Globe2 size={13} />Открытая</>}</span>;
}

export function JoinRoomCard({ room }: { room: RoomInfo }) {
  return <CatalogCard room={room} badge={<Access room={room} />}>
    {room.goal && <p>{room.goal}</p>}
  </CatalogCard>;
}

function LinkedRoom({ address }: { address: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { data, error, reload } = useResource<RoomInfo>("/spaces/link/" + encodeURIComponent(address), "community");
  useEffect(() => {
    if (error === "Владелец исключил вас из комнаты") {
      toast(error, "error");
      navigate(communityPath, { replace: true });
    }
  }, [error, navigate, toast]);
  return <>
    <Link className="co-text" to={communityPath}>← Все комнаты</Link>
    {error && <Retry error={error} reload={reload} />}
    {data && <JoinRoomCard room={{ ...data, access: "?address=" + encodeURIComponent(address) }} />}
  </>;
}

function MySpaces({ rooms }: { rooms: RoomInfo[] }) {
  const invites = rooms.filter(room => room.invitationId);
  return <>
    {invites.length ? <section className="catalog-results">
      {invites.map(room => <JoinRoomCard key={room.invitationId} room={{ ...room, access: inviteAccess(room) }} />)}
    </section> : <p className="co-empty">Нет активных приглашений</p>}
  </>;
}

export default function Spaces({ rooms }: { rooms?: RoomInfo[] }) {
  const { address } = useParams();
  const { data } = useDirectory();
  const toast = useToast();
  const current = data.rooms.find(r => r.joined);
  function create() {
    if (current?.adminId === data.me.id) toast("У вас уже есть активная комната", "error");
    else setModal("create");
  }
  const [modal, setModal] = useState<"link" | "create" | null>(null);
  const navigate = useNavigate();
  function openLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("address")).trim();
    try {
      const url = new URL(text);
      const match = /^\/coworking\/join\/([a-z0-9-]{3,36})$/i.exec(url.pathname);
      if (match && url.origin === location.origin) {
        setModal(null);
        navigate(linkPath(match[1]));
        return;
      }
    } catch { /* Показываем общую подсказку. */ }
    toast("Вставьте ссылку на комнату StudyHub", "error");
  }
  return <div className="co-directory co-catalog">
    <div className="co-between">
      <h1>{rooms ? "Приглашения" : "Поиск комнат"}</h1>
      {!rooms && <div className="co-actions">
        <button className="button" onClick={() => setModal("link")}>Войти по ссылке</button>
        <button className="button button-primary" onClick={create}><Plus />Создать комнату</button>
      </div>}
    </div>
    {rooms ? <MySpaces rooms={rooms} /> : address ? <LinkedRoom address={address} /> : <Catalog />}
    {modal === "create" && <SpaceForm current={current} close={() => setModal(null)} />}
    {modal === "link" && <Modal title="Войти по ссылке" close={() => setModal(null)}>
      <form className="co-form" onSubmit={openLink}>
        <label>Ссылка на комнату<input className="co-field" name="address" required /></label>
        <button className="button button-primary">Открыть комнату</button>
      </form>
    </Modal>}
  </div>;
}
