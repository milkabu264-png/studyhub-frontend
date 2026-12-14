import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import "./ThemeToggle.css";

const themeKey = "studyhub-theme";

export default function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");

  function apply(theme: "dark" | "light") {
    document.documentElement.dataset.theme = theme;
    setDark(theme === "dark");
  }

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== themeKey && event.key !== null) return;
      if (event.newValue === "light" || event.newValue === "dark") apply(event.newValue);
      else apply(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function toggle() {
    const next = dark ? "light" : "dark";
    apply(next);
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      // Без доступа к хранилищу тема сохраняется до перезагрузки.
    }
  }

  const label = dark ? "Светлая тема" : "Тёмная тема";
  return (
    <button className="theme-toggle" type="button" onClick={toggle} aria-label={label} title={label}>
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
      <span>{label}</span>
    </button>
  );
}
