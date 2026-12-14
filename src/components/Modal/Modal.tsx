import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import "./Modal.css";

interface ModalProps {
  title: string;
  children: ReactNode;
  close: () => void;
  role?: "dialog" | "alertdialog";
}

export default function Modal({ title, children, close, role = "dialog" }: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // В формах сразу доступно первое поле, в подтверждениях — «Отмена».
    element.querySelector<HTMLInputElement>("input")?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="modal"
      role={role}
      aria-labelledby={titleId}
      onCancel={close}
      onMouseDown={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <header className="modal-header">
        <h2 id={titleId}>{title}</h2>
        {role === "dialog" && (
          <button type="button" className="modal-close" aria-label="Закрыть" onClick={close}>
            <X size={18} />
          </button>
        )}
      </header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
