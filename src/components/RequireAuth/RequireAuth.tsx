import { useDestination } from "./useDestination";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import useAuth from "../../features/auth/useAuth";

function SessionUnavailable({ retry }: { retry: () => void }) {
  return (
    <div className="auth-loading" role="alert">
      <p>Не удалось проверить сессию. Проверьте подключение.</p>
      <button className="button button-primary" type="button" onClick={retry}>Повторить</button>
    </div>
  );
}

export function RequireAuth() {
  const { pathname } = useLocation();
  const { status, retrySession } = useAuth();
  if (status === "loading") return <div className="auth-loading">Загружаем…</div>;
  if (status === "unavailable") return <SessionUnavailable retry={retrySession} />;
  return status === "guest" ? <Navigate to="/login" state={{ from: pathname }} replace /> : <Outlet />;
}

export function GuestOnly() {
  const destination = useDestination();
  const { status, retrySession } = useAuth();
  if (status === "loading") return <div className="auth-loading">Загружаем…</div>;
  if (status === "unavailable") return <SessionUnavailable retry={retrySession} />;
  return status === "authenticated" ? <Navigate to={destination} replace /> : <Outlet />;
}
