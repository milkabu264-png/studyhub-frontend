import { Outlet } from "react-router-dom";
import Navbar from "../Navbar/Navbar";
import { useConnection } from "../../features/community/community";
import FocusProvider from "../../features/focus/FocusProvider";

import "./AppLayout.css";

//FocusProvider здесь, а не на главной: таймер продолжает идти, даже если уйти в блокнот
export default function AppLayout() {
  const connected = useConnection();
  return (
    <FocusProvider>
      <div className="app-layout">
        <Navbar />

        <main className="app-content">
          <Outlet context={{ connected }} />
        </main>
      </div>
    </FocusProvider>
  );
}
