import { useEffect, useRef } from "react";
import useToast from "../../components/Toast/useToast";
import { Navigate, Route, Routes, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { communityPath, DirectoryContext, invitationsPath, roomPath, type useResource, type Community } from "./community";
import { Retry, Tabs } from "./Shared";
import Spaces from "./Spaces";
import Friends from "./Friends";
import Room from "./Room";
import { RoomDirectory } from "./RoomChatPanel";
import "./Coworking.css";

export default function Coworking() {
  const { connected, community } = useOutletContext<{
    connected: boolean; community: ReturnType<typeof useResource<Community>>;
  }>();
  const { data, error, reload, received } = community;
  const toast = useToast();
  const prior = useRef<Community>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!data) return;
    if (data.notice && data.notice !== prior.current?.notice) {
      toast(data.notice, "info");
      if (pathname.startsWith(communityPath + "/rooms/") && !data.rooms.some(room => room.joined)) {
        navigate(communityPath, { replace: true });
      }
    }
    if (data.inactiveSince) {
      const key = "studyhub:inactive:" + data.me.id;
      if (localStorage.getItem(key) !== String(data.inactiveSince)) {
        toast("Ваше участие в комнате прекращено из-за длительного бездействия", "info");
        localStorage.setItem(key, String(data.inactiveSince));
      }
    }
    const previous = prior.current;
    prior.current = data;
    if (!previous) return;
    if (data.inactiveSince && data.inactiveSince !== previous.inactiveSince &&
      previous.rooms.some(r => r.joined && roomPath(r.id) === pathname) && !data.rooms.some(r => r.joined)) {
      navigate(communityPath, { replace: true });
    }
    for (const room of previous.rooms) {
      if (!room.invitationId || data.rooms.some(r => r.invitationId === room.invitationId || r.id === room.id && r.joined)) continue;
      if (Date.parse(room.expiresAt!) <= Date.parse(data.serverTime)) {
        toast("Срок действия приглашения истёк", "info");
      }
    }
  }, [data, toast, navigate, pathname]);
  return <div className="co">
    {error && <Retry error={error} reload={reload} />}
    {!connected && data && <div role="status" className="co-notice">Восстанавливаем связь с чатом…</div>}
    {!data && !error && <p>Загружаем пространства…</p>}
    {data && <DirectoryContext.Provider value={{ data, received }}>
      <Tabs community={data} />
      <Routes>
        <Route index element={<RoomDirectory key="catalog" userId={data.me.id}><Spaces /></RoomDirectory>} />
        <Route path="join/:address" element={<RoomDirectory key="link" userId={data.me.id}><Spaces /></RoomDirectory>} />
        <Route path="mine" element={<Navigate to={invitationsPath} replace />} />
        <Route path="invitations" element={<RoomDirectory key="invites" userId={data.me.id}><Spaces rooms={data.rooms} /></RoomDirectory>} />
        <Route path="rooms/:id" element={<Room community={data} />} />
        <Route path="friends/:peer?" element={<Friends community={data} />} />
        <Route path="*" element={<Navigate to={communityPath} replace />} />
      </Routes>
    </DirectoryContext.Provider>}
  </div>;
}
