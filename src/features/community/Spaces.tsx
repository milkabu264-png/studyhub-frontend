import { USE_LOCAL_DATA } from "../../services/apiMode";
import Modal from "../../components/Modal/Modal";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Globe2, Link2, LockKeyhole, Plus } from "lucide-react";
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

function OpenByLink({ close }: { close: () => void }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [invalid, setInvalid] = useState(false);
  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("link")).trim();
    const prefix = window.location.origin + (USE_LOCAL_DATA ? linkPath("") : "/rooms/");
    const id = value.slice(prefix.length);
    if (!value.startsWith(prefix) || !/^[a-z0-9-]+$/i.test(id)) {
      setInvalid(true);
      return;
    }
    navigate(linkPath(id), { state: { search } });
    close();
  }
  return <Modal title="Войти по ссылке" close={close}>
    <form className="co-form" onSubmit={open}>
      <label>Ссылка на комнату
        <input className="co-field" name="link" inputMode="url" aria-invalid={invalid}
          placeholder={window.location.origin + (USE_LOCAL_DATA ? linkPath("…") : "/rooms/…")} onChange={() => setInvalid(false)} />
      </label>
      {invalid && <span className="error-text" role="alert">Вставьте ссылку на комнату StudyHub</span>}
      <button className="button button-primary">Открыть комнату</button>
    </form>
  </Modal>;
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
  const [modal, setModal] = useState<"create" | "link" | null>(null);
  return <div className="co-directory co-catalog">
    <div className="co-between">
      <h1>{rooms ? "Приглашения" : "Поиск комнат"}</h1>
      {!rooms && <div className="catalog-actions">
        <button className="button" aria-label="Войти по ссылке" onClick={() => setModal("link")}>
          <Link2 /><span>Войти по ссылке</span>
        </button>
        <button className="button button-primary" aria-label="Создать комнату" onClick={create}><Plus />Создать</button>
      </div>}
    </div>
    {rooms ? <MySpaces rooms={rooms} /> : address ? <LinkedRoom address={address} /> : <Catalog />}
    {modal === "create" && <SpaceForm current={current} close={() => setModal(null)} />}
    {modal === "link" && <OpenByLink close={() => setModal(null)} />}
  </div>;
}
