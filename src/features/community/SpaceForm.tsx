import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import useFocus from "../focus/useFocus";
import { change, refresh, entered, useAction, type RoomInfo } from "./community";
import { roomCategories } from "./roomCategories";
import Modal from "../../components/Modal/Modal";

export function TransitionText({ name }: { name: string }) {
  const focus = useFocus();
  return <p>Перейти в комнату „{name}“? Вы покинете текущую комнату.
    {focus.spaceId && " Фокус в текущей комнате прервётся. Время без учёта пауз будет учтено в вашей личной статистике."}</p>;
}

export default function SpaceForm({ room, current, close }: {
  room?: RoomInfo; current?: RoomInfo; close: () => void;
}) {
  const { busy, run, error } = useAction(true);
  const navigate = useNavigate();
  const [closed, setClosed] = useState(room?.closed ?? true);
  const [pending, setPending] = useState<Record<string, unknown> | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  function save(input: Record<string, unknown>) {
    void run(async () => {
      if (room) {
        await change("/spaces/" + room.id, "PUT", input);
        refresh("*");
      } else {
        const id = await change<string>("/spaces", "POST", input);
        navigate(entered(id));
      }
      close();
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? room?.name ?? "").trim();
    const address = String(form.get("address") ?? "").trim();
    const capacity = Number(form.get("capacity"));
    const goal = String(form.get("goal") ?? "").trim();
    const errors: Record<string, string> = {};
    if (!room && (!name || name.length > 50)) errors.name = "Введите название до 50 символов";
    if (goal.length > 1000) errors.goal = "Описание должно быть не длиннее 1000 символов";
    if (!Number.isInteger(capacity) || capacity < 2 || capacity > 50) errors.capacity = "Укажите от 2 до 50 мест";
    else if (room && capacity < room.memberCount) errors.capacity = "Вместимость меньше числа участников";
    if (!closed && !/^[a-z0-9-]{3,30}$/i.test(address)) errors.address = "Введите 3–30 латинских букв, цифр или дефисов";
    setFields(errors);
    if (Object.keys(errors).length) return;
    const input = room ? { closed, address, capacity } :
      { name, goal, category: form.get("category"), closed, address, capacity, previousId: current?.id ?? null, previousMembershipId: current?.membershipId };
    if (room ? room.closed && !closed : current) setPending(input);
    else save(input);
  }

  return <Modal title={room ? "Настройки комнаты" : "Создать комнату"} close={close}>
    <form className="co-form" onSubmit={submit} noValidate>
      <div className="co-form" hidden={!!pending}>
        {!room && <>
          <label>Название<input className="co-field" name="name" required placeholder="Математика" autoFocus />
            {fields.name && <small role="alert">{fields.name}</small>}</label>
          <label>Описание<textarea className="co-field" name="goal" rows={3} placeholder="Чем займёмся?" />
            {fields.goal && <small role="alert">{fields.goal}</small>}</label>
          <label>Категория<select className="co-field" name="category" defaultValue="other">
            {Object.entries(roomCategories).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select></label>
        </>}
        <label>Вместимость<input type="number" className="co-field" name="capacity" min="2" max="50"
          defaultValue={room?.capacity ?? 10} required />
          {fields.capacity && <small role="alert">{fields.capacity}</small>}</label>
        <fieldset>
          <legend>Доступ</legend>
          <label><input type="radio" name="type" checked={closed} onChange={() => setClosed(true)} /> Приватная · по ссылке или приглашению</label>
          <label><input type="radio" name="type" checked={!closed} onChange={() => setClosed(false)} /> Открытая · доступна в каталоге</label>
        </fieldset>
        {!closed && <label>Короткий адрес<input className="co-field" name="address" placeholder="study-group"
          defaultValue={room?.closed ? "" : room?.address} />
          <small role={fields.address ? "alert" : undefined}>{fields.address ?? "3–30 латинских букв, цифр или дефисов"}</small></label>}
        <button className="button button-primary" disabled={busy || !!pending}>{room ? "Сохранить" : "Создать"}</button>
      </div>
      {pending && <div role="alertdialog">
        {room ? <p>Сделать комнату открытой? Вся история переписки станет доступна для чтения авторизованным пользователям, имеющим доступ к комнате.</p>
          : <TransitionText name={String(pending.name)} />}
        <div className="co-actions">
          <button type="button" className="button" disabled={busy} onClick={() => setPending(null)}>{room ? "Отмена" : "Остаться"}</button>
          <button type="button" className="button button-primary" disabled={busy} onClick={() => save(pending)}>{room ? "Сделать открытой" : "Перейти"}</button>
        </div>
      </div>}
      {error && <div role="alert" className="co-notice">{error}</div>}
    </form>
  </Modal>;
}
