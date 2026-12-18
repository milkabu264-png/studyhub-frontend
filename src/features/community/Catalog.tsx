import type { ReactNode } from "react";
import { USE_LOCAL_DATA } from "../../services/apiMode";
import { useLocation, useSearchParams } from "react-router-dom";
import { CodeXml, FlaskConical, Languages, Layers, Search } from "lucide-react";
import { get, useResource, type RoomInfo } from "./community";
import { capacityOf } from "./spaceOptions";
import { roomCategories, roomCategory } from "./roomCategories";
import RoomEntry, { InvitationActions } from "./RoomEntry";
import { OccupancyBar, Retry } from "./Shared";
import RoomPreview from "./RoomPreview";
import { RoomChatButton } from "./RoomChatPanel";
import "./Catalog.css";

const icons = { it: CodeXml, chemistry: FlaskConical, languages: Languages, other: Layers };
const pageSize = 20;

// API отдаёт страницы без общего количества. Фильтруем и сортируем весь каталог.
async function loadCatalog() {
  const rooms = new Map<string, RoomInfo>();
  for (let offset = 0; ; ) {
    const page = await get<RoomInfo[]>("/spaces?offset=" + offset);
    const previousSize = rooms.size;
    for (const room of page) rooms.set(room.id, room);
    if (page.length < pageSize || rooms.size === previousSize) break;
    offset += page.length;
  }
  return [...rooms.values()];
}

function normalize(text: string) {
  return text.toLowerCase().replaceAll("ё", "е");
}

function matches(room: RoomInfo, query: string) {
  return normalize(room.name).includes(query) || normalize(room.address ?? "").includes(query);
}

function freeSeats(room: RoomInfo) {
  return capacityOf(room) - room.memberCount;
}

interface CatalogCardProps {
  room: RoomInfo;
  badge?: ReactNode;
  children?: ReactNode;
}

export function CatalogCard({ room, badge, children }: CatalogCardProps) {
  const location = useLocation();
  const search = location.search || location.state?.search;
  const category = roomCategory(room.category);
  const Icon = icons[category];
  const card = <article className="catalog-card">
    <Icon size={22} aria-hidden />
    <div>
      <div className="catalog-title">
        <RoomEntry room={room} search={search} />
        {badge}
      </div>
      <p>{roomCategories[category]}</p>
    </div>
    <div className="catalog-side">
      <strong className="catalog-occupancy">{room.memberCount} из {capacityOf(room)} мест занято</strong>
      <RoomChatButton room={room} />
    </div>
    <OccupancyBar room={room} />
    {children && <div className="catalog-details">{children}</div>}
  </article>;

  return <>
    {room.access?.startsWith("?invitation=") && <InvitationActions room={room} />}
    <RoomPreview room={room}>{card}</RoomPreview>
  </>;
}

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const serverQuery = USE_LOCAL_DATA ? "" : query.trim();
  const source = USE_LOCAL_DATA ? loadCatalog : "/spaces?q=" + encodeURIComponent(serverQuery);
  const { data, error, reload } = useResource<RoomInfo[]>(source, "community", undefined, "Не удалось загрузить список комнат. Попробуйте позже");
  const category = params.get("category") ?? "all";
  const sort = params.get("sort") ?? "new";
  const available = params.get("available") === "1";
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (key !== "page") next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const term = normalize(query.trim());
  const rooms = (data ?? []).filter(room =>
    (!available || freeSeats(room) > 0) &&
    (category === "all" || roomCategory(room.category) === category) && (!USE_LOCAL_DATA || matches(room, term))
  );
  if (sort === "old") rooms.reverse();
  rooms.sort((a, b) => {
    if (sort === "popular") return b.memberCount / capacityOf(b) - a.memberCount / capacityOf(a);
    if (sort === "name") return a.name.localeCompare(b.name, "ru");
    if (sort === "free") return freeSeats(b) - freeSeats(a);
    return 0;
  });
  const pages = Math.ceil(rooms.length / pageSize);
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.get("page"))) || 1));
  function turnPage(next: number) {
    update("page", String(next));
    document.querySelector(".catalog-results")?.scrollIntoView({ block: "start" });
  }

  return <>
    <div className="catalog-filters" role="search">
      <label className="catalog-query">
        <Search size={19} aria-hidden />
        <input className="co-field" type="search" maxLength={200} aria-label="Поиск комнат"
          placeholder="Название или короткий адрес" value={query} onChange={event => update("q", event.target.value)} />
      </label>
      <div className="catalog-categories" role="group" aria-label="Категории">
        {Object.entries({ all: "Все", ...roomCategories }).map(([id, label]) =>
          <button key={id} type="button" aria-pressed={category === id}
            onClick={() => update("category", id === "all" ? "" : id)}>{label}</button>)}
        <button type="button" aria-pressed={available} onClick={() => update("available", available ? "" : "1")}>Есть места</button>
      </div>
      <select className="co-field catalog-sort" aria-label="Сортировка" value={sort} onChange={event => update("sort", event.target.value)}>
        <option value="new">Сначала новые</option>
        <option value="old">Сначала старые</option>
        <option value="popular">По заполненности</option>
        <option value="free">Больше свободных мест</option>
        <option value="name">По названию</option>
      </select>
    </div>
    {error && <Retry error={error} reload={reload} />}
    {!data && !error && <p role="status">Ищем комнаты…</p>}
    {data && <section className="catalog-results">
      <h2 aria-live="polite">Найдено комнат: {rooms.length}</h2>
      {rooms.slice((page - 1) * pageSize, page * pageSize).map(room => <CatalogCard key={room.id} room={room} />)}
      {pages > 1 && <nav className="co-between" aria-label="Страницы каталога">
        <button className="button" disabled={page === 1} onClick={() => turnPage(page - 1)}>Назад</button>
        <span>{page} из {pages}</span>
        <button className="button" disabled={page === pages} onClick={() => turnPage(page + 1)}>Далее</button>
      </nav>}
      {!rooms.length && <div className="catalog-empty">
        {!data.length ? "Комнаты не найдены. Создайте первую комнату." : <>
          <p>Комнаты не найдены</p>
          <button className="co-text" onClick={() => setParams({}, { replace: true })}>Показать все комнаты</button>
        </>}
      </div>}
    </section>}
  </>;
}
