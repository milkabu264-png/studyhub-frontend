import { Navigate, Route, Routes, useOutletContext } from "react-router-dom";
import { communityPath, useResource, type Community } from "./community";
import { Retry, Tabs } from "./Shared";
import Spaces from "./Spaces";
import Friends from "./Friends";
import Room from "./Room";
import { RoomDirectory } from "./RoomChatPanel";
import "./Coworking.css";

export default function Coworking() {
  const { connected } = useOutletContext<{ connected: boolean }>();
  const { data, error, reload } = useResource<Community>("", "community");
  return <div className="co">
    {error && <Retry error={error} reload={reload} />}
    {!connected && data && <div role="status" className="co-notice">Восстанавливаем связь с чатом…</div>}
    {!data && !error && <p>Загружаем пространства…</p>}
    {data && <Tabs community={data} />}
    {data && <Routes>
      <Route index element={<RoomDirectory key="catalog" userId={data.me.id}><Spaces /></RoomDirectory>} />
      <Route path="mine" element={<RoomDirectory key="mine" userId={data.me.id}><Spaces rooms={data.rooms} /></RoomDirectory>} />
      <Route path="rooms/:id" element={<Room community={data} />} />
      <Route path="friends/:peer?" element={<Friends community={data} />} />
      <Route path="*" element={<Navigate to={communityPath} replace />} />
    </Routes>}
  </div>;
}
