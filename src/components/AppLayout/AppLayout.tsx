import { Outlet } from "react-router-dom";
import CommunityAlerts from "../../features/community/CommunityAlerts";
import Navbar from "../Navbar/Navbar";
import { useConnection, useResource, type Community } from "../../features/community/community";
import FocusProvider from "../../features/focus/FocusProvider";

import "./AppLayout.css";

//FocusProvider здесь, а не на главной: таймер продолжает идти, даже если уйти в блокнот
export default function AppLayout() {
  const connected = useConnection();
  const community = useResource<Community>("", "community");
  return (
    <FocusProvider>
      <div className="app-layout">
        <Navbar />
        {community.data && <CommunityAlerts data={community.data} received={community.received} />}

        <main className="app-content">
          <Outlet context={{ connected, community }} />
        </main>
      </div>
    </FocusProvider>
  );
}
