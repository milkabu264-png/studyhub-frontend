import { useState } from "react";

import useConfirm from "../../components/ConfirmDialog/useConfirm";
import useFocus from "../focus/useFocus";
import ConfirmDialog from "../../components/ConfirmDialog/ConfirmDialog";

import "./settings.css";

interface AccountActionsProps {
  onLogout: () => Promise<void>;
  //возвращает текст ошибки (например, «Неверный пароль») или null, если аккаунт удалён
  onDelete: (password: string) => Promise<string | null>;
}

//раздел с выходом и удалением аккаунта (п. 1.1.3, 1.1.5)

export default function AccountActions({ onLogout, onDelete }: AccountActionsProps) {
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const focus = useFocus();
  const confirm = useConfirm();
  async function handleLogout() {
    if ((focus.phase === "running" || focus.phase === "paused") && !await confirm({
      title: "Выйти из аккаунта?",
      text: "Текущий фокус прервётся. Время без учёта пауз будет учтено в вашей личной статистике.",
      cancelText: "Остаться", confirmText: "Завершить фокус и выйти",
    })) return;
    setIsBusy(true);
    await onLogout();
  }

  async function handleDelete() {
    setIsBusy(true);
    const error = await onDelete(password);
    setIsBusy(false);

    if (error) {
      setDeleteError(error);
    }
  }

  function closeDelete() {
    setIsDeleteOpen(false);
    setPassword("");
    setDeleteError(null);
  }

  return (
    <section className="settings-section">
      <h2>Выход и удаление</h2>

      <div className="settings-actions">
        <button
          type="button"
          className="button"
          disabled={isBusy || focus.busy}
          onClick={() => void handleLogout()}
        >
          Выйти
        </button>

        <button
          type="button"
          className="button button-danger-quiet"
          onClick={() => setIsDeleteOpen(true)}
        >
          Удалить аккаунт
        </button>
      </div>

      {/* удаление подтверждается паролем в диалоге */}
      {isDeleteOpen && (
        <ConfirmDialog
          title="Удалить аккаунт насовсем?"
          text="Задачи, сессии фокуса, записи и статистика удалятся без возможности восстановления."
          confirmText={isBusy ? "Удаляем…" : "Удалить навсегда"}
          danger
          confirmDisabled={!password || isBusy}
          onConfirm={() => void handleDelete()}
          onCancel={closeDelete}
        >
          <label className="settings-field">
            Пароль

            <input
              id="deletePassword"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setDeleteError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && password && !isBusy) {
                  void handleDelete();
                }
              }}
            />
          </label>

          {deleteError && <p className="confirm-error" role="alert">{deleteError}</p>}
        </ConfirmDialog>
      )}
    </section>
  );
}
