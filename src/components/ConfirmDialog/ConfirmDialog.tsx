import Modal from "../Modal/Modal";
import type { ReactNode } from "react";

import "./ConfirmDialog.css";

export interface ConfirmDialogProps {
  title: string;
  text?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  //красная кнопка — для необратимых действий
  danger?: boolean;
  //кнопка подтверждения недоступна (например, пока не введён пароль)
  confirmDisabled?: boolean;
  //дополнительное содержимое: поле пароля, ошибка
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

//окно подтверждения внутри страницы (вместо window.confirm):
//все необратимые действия спрашивают «Вы точно…?» (п. 2.10)

export default function ConfirmDialog({
  title,
  text,
  confirmText = "Подтвердить",
  cancelText = "Отмена",
  danger = false,
  confirmDisabled = false,
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} close={onCancel} role="alertdialog">
      <div className="confirm-dialog">
        {text && <div className="confirm-text">{text}</div>}

        {children}

        <div className="modal-actions">
          <button
            type="button"
            className="button"
            onClick={onCancel}
          >
            {cancelText}
          </button>

          <button
            type="button"
            className={danger ? "button button-danger" : "button button-primary"}
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </Modal>
  );
}
