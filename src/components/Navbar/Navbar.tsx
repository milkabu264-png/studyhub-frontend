import { Flame, House, NotebookPen, ChartNoAxesColumn, UsersRound, Settings, Timer } from "lucide-react";
import {Link, NavLink} from 'react-router-dom';
import useAuth from "../../features/auth/useAuth";
import useFocus from "../../features/focus/useFocus";
import { formatClock } from "../../features/focus/focusUtils";
import ThemeToggle from "../ThemeToggle/ThemeToggle";
import "./Navbar.css";

export default function Navbar() {
  //имя берём из аккаунта — после сохранения в настройках оно сразу обновится здесь
  const { user } = useAuth();
  const name = user?.name ?? "";

  //идёт фокус — показываем оставшееся время на любой странице
  const focus = useFocus();
  const isFocusActive = focus.phase === "running" || focus.phase === "paused";

  return (
    <header className="navbar">
      <div className="navbar-logo">
        <span className="navbar-logo-mark">
          <Flame aria-hidden size={20} />
        </span>
        StudyHub
      </div>

      <nav className="navbar-links">
        {/* end — чтобы «Главная» не подсвечивалась на других страницах */}
        <NavLink to="/" end>
          <House aria-hidden size={17} />
          Задачи
        </NavLink>

        <NavLink to="/notebook">
          <NotebookPen aria-hidden size={17} />
          тетрадка смерти
        </NavLink>

        <NavLink to="/statistics">
          <ChartNoAxesColumn aria-hidden size={17} />
          Моя статистика
        </NavLink>

        <NavLink to="/coworking">
          <UsersRound aria-hidden size={17} />
          Коворкинг
        </NavLink>

        <NavLink to="/settings">
          <Settings aria-hidden size={17} />
          Настройки
        </NavLink>
      </nav>

      <div className="navbar-right">
        {isFocusActive && (
          <Link to={focus.spaceId ? `/coworking/rooms/${focus.spaceId}` : "/"} state={{ openFocus: true }} className="navbar-focus" title="Открыть фокус-таймер">
            <Timer size={16} aria-hidden />
            {focus.phase === "paused" ? "Пауза" : "Фокус"} · {formatClock(focus.spaceId ? focus.elapsedMs : focus.remainingMs)}
          </Link>
        )}

        <ThemeToggle />
        {name && (
          <NavLink to="/settings" className="navbar-user" title="Настройки профиля">
            <span className="navbar-user-avatar" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="navbar-user-name">{name}</span>
          </NavLink>
        )}
      </div>
    </header>
  );
}
