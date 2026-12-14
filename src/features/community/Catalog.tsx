import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Atom, BookOpen, CodeXml, FlaskConical, Layers, Search } from "lucide-react";
import { get, roomPath, useResource, type RoomInfo } from "./community";
import { capacityOf, categories, categoryOf, formats, type Category } from "./spaceOptions";
import { OccupancyBar, Retry } from "./Shared";
import RoomPreview from "./RoomPreview";
import { RoomChatButton } from "./RoomChatPanel";
import "./Catalog.css";

const icons = { it: CodeXml, math: Atom, humanities: BookOpen, chemistry: FlaskConical, other: Layers };
const aliases = { it: "it айти", math: "физмат", humanities: "гуманитарка", chemistry: "химбио", other: "" };
const pageSize = 30;

// API отдаёт страницы без общего количества. Фильтруем и сортируем весь каталог.
async function loadCatalog() {
  const rooms = new Map<string, RoomInfo>();
  for (let offset = 0; ; offset += pageSize) {
    const page = await get<RoomInfo[]>("/spaces?offset=" + offset);
    const previousSize = rooms.size;
    for (const room of page) rooms.set(room.id, room);
    if (page.length < pageSize || rooms.size === previousSize) break;
  }
  return [...rooms.values()];
}

function normalize(text: string) {
  return text.toLowerCase().replaceAll("ё", "е");
}

function matches(room: RoomInfo, words: string[]) {
  const category = categoryOf(room);
  const text = normalize([room.name, room.goal, categories[category], aliases[category],
    room.format && formats[room.format]].join(" "));
  return words.every(word => text.includes(word));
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
  const category = categoryOf(room);
  const Icon = icons[category];
  const description = [
    categories[category],
    room.format && formats[room.format],
    room.focusMinutes && `${room.focusMinutes}\u00a0мин`,
  ].filter(Boolean).join("\u00a0· ");

  const card = <article className="catalog-card">
    <Icon size={22} aria-hidden />
    <div>
      <div className="catalog-title">
        <h3>{children ? room.name : <Link className="catalog-open" to={roomPath(room.id)}>{room.name}</Link>}</h3>
        {badge}
      </div>
      <p>{description}</p>
    </div>
    <div className="catalog-side">
      <strong className="catalog-occupancy">{room.memberCount}/{capacityOf(room)}</strong>
      <RoomChatButton room={room} />
    </div>
    <OccupancyBar room={room} />
    {children && <div className="catalog-details">{children}</div>}
  </article>;

  return children && !room.invitedBy ? card : <RoomPreview room={room}>{card}</RoomPreview>;
}

export default function Catalog() {
  const { data, error, reload } = useResource(loadCatalog, "community");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [sort, setSort] = useState("popular");
  const [limit, setLimit] = useState(pageSize);
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const rooms = (data ?? []).filter(room =>
    (category === "all" || categoryOf(room) === category) && matches(room, words)
  );
  rooms.sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "ru");
    if (sort === "free") return freeSeats(b) - freeSeats(a);
    return b.memberCount - a.memberCount;
  });

  return <>
    <div className="catalog-filters" role="search" onChange={() => setLimit(pageSize)}>
      <label className="catalog-query">
        <Search size={19} aria-hidden />
        <input className="co-field" type="search" maxLength={200} aria-label="Поиск пространств"
          placeholder="Найти комнату…" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <div className="catalog-categories" role="group" aria-label="Категории">
        {Object.entries({ all: "Все", ...categories }).map(([id, label]) =>
          <button key={id} type="button" aria-pressed={category === id}
            onClick={() => { setCategory(id as typeof category); setLimit(pageSize); }}>{label}</button>)}
      </div>
      <select className="co-field catalog-sort" aria-label="Сортировка" value={sort} onChange={event => setSort(event.target.value)}>
        <option value="popular">Популярные</option>
        <option value="free">Больше свободных мест</option>
        <option value="name">По названию</option>
      </select>
    </div>
    {error && <Retry error={error} reload={reload} />}
    {!data && !error && <p role="status">Ищем пространства…</p>}
    {data && <section className="catalog-results">
      <h2 aria-live="polite">Найдено комнат: {rooms.length}</h2>
      {rooms.slice(0, limit).map(room => <CatalogCard key={room.id} room={room} />)}
      {rooms.length > limit && <button className="button" onClick={() => setLimit(limit + pageSize)}>Показать ещё</button>}
      {!rooms.length && <div className="catalog-empty">
        {!data.length ? "Открытых пространств пока нет" : <>
          <p>Подходящих комнат нет</p>
          <button className="co-text" onClick={() => {
            setQuery(""); setCategory("all"); setLimit(pageSize);
          }}>Показать все комнаты</button>
        </>}
      </div>}
    </section>}
  </>;
}
