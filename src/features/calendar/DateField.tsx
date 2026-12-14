import { useId, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import Calendar from "./Calendar";
import "./DateField.css";

interface DateFieldProps {
  label: string;
  value: string;
  min?: string;
  error?: string;
  onChange: (day: string) => void;
}

export default function DateField({ label, value, min, error, onChange }: DateFieldProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const panel = popup.current!;
    if (!panel.showPopover) return;
    panel.popover = "auto";
    trigger.current!.popoverTargetElement = panel;
    const sync = () => setOpen(panel.matches(":popover-open"));
    panel.addEventListener("toggle", sync);
    return () => panel.removeEventListener("toggle", sync);
  }, []);

  function choose(day: string) {
    onChange(day);
    popup.current?.hidePopover();
    trigger.current?.focus();
  }

  return (
    <div className="date-field">
      <label htmlFor={id}>{label}</label>
      <div className="date-control">
        <input id={id} type="date" min={min} value={value}
          aria-invalid={!!error} className={error ? "input-error" : ""}
          onChange={event => onChange(event.target.value)} />
        <button ref={trigger} type="button" className="date-trigger" aria-label="Открыть календарь">
          <CalendarDays size={17} />
        </button>
        <div ref={popup} className="date-popup">
          {open && <Calendar selectedDate={value} min={min} onSelect={choose} />}
        </div>
      </div>
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}
