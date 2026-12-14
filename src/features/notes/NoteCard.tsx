import { Pencil, Trash2 } from "lucide-react";
import type { Note } from "../../types/note";
import { getNoteDateLabel } from "./noteUtils";
import "./NoteCard.css";

interface NoteCardProps {
  note: Note;
  onEdit: (note: Note) => void;
  //подтверждение удаления спрашивает страница
  onDelete: (note: Note) => void;
}

//карточка одной заметки: заголовок, текст и дата

export default function NoteCard({
  note,
  onEdit,
  onDelete,
}: NoteCardProps) {
  return (
    <article className="note-card">
      <div className="note-card-header">
        <h3>{note.title}</h3>

        <div className="note-card-actions">
          <button
            type="button"
            className="note-card-button note-card-hidden"
            aria-label="Изменить заметку"
            title="Изменить"
            onClick={() => onEdit(note)}
          >
            <Pencil size={16} />
          </button>

          <button
            type="button"
            className="note-card-button note-card-hidden note-card-delete"
            aria-label="Удалить заметку"
            title="Удалить"
            onClick={() => onDelete(note)}
          >
            <Trash2 size={16} />
          </button>

        </div>
      </div>

      <p className="note-card-text">{note.text}</p>

      <div className="note-card-footer">
        <span className="note-card-date">{getNoteDateLabel(note.updatedAt)}</span>
      </div>
    </article>
  );
}
