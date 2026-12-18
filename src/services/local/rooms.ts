import { roomCategories, roomCategory, type RoomCategory } from "../../features/community/roomCategories";
import { fail, type LocalAccount, type LocalState } from "./storage";
import { leaveFocus } from "./focus";

export interface RoomInput {
  name: string;
  goal: string;
  category: RoomCategory;
  capacity: number;
  closed: boolean;
  address: string;
}
export interface Room extends RoomInput {
  id: string;
  members: number[];
  owner?: number;
  excluded: number[];
  invites: { id: string; sender: number; recipient: number; expires: number }[];
  activity: Record<number, number>;
  joinedAt: Record<number, number>;
  emptySince?: number;
}

export const lifetime = 10 * 60_000;
const idleLimit = 24 * 60 * 60_000;

export function leaveRoom(room: Room, account: LocalAccount, at: number, excluded = false) {
  const id = account.user.id;
  if (!room.members.includes(id)) return;
  leaveFocus(account, room.id, at);
  room.members = room.members.filter(uid => uid !== id);
  delete room.activity[id];
  delete room.joinedAt[id];
  if (room.owner === id) room.owner = room.members[0];
  if (!room.members.length) room.emptySince = at;
  if (excluded) {
    room.excluded.push(id);
    room.invites = room.invites.filter(i => i.sender !== id && i.recipient !== id);
  }
}

export function nextChange(rooms: Room[]) {
  let next = Infinity;
  for (const room of rooms) {
    for (const invite of room.invites) next = Math.min(next, invite.expires);
    for (const id of room.members) next = Math.min(next, room.activity[id] + idleLimit + 1);
    if (room.emptySince) next = Math.min(next, room.emptySince + lifetime);
  }
  return Number.isFinite(next) ? new Date(next).toISOString() : undefined;
}

export function maintainRooms(db: LocalState, now: number) {
  const state = db.community;
  if (!state) return;
  const joined = new Set<number>();
  for (const room of state.rooms) {
    // Старые локальные комнаты не содержали адреса и времени входа.
    room.address ??= room.closed ? crypto.randomUUID() : room.id.replaceAll("-", "").slice(0, 20);
    room.capacity ??= 50;
    room.category = roomCategory(room.category);
    room.owner ??= room.members[0];
    room.activity ??= {};
    room.joinedAt ??= {};
    for (const invite of room.invites) {
      invite.id ??= crypto.randomUUID();
      invite.expires ??= now + lifetime;
    }
    room.invites = room.invites.filter(i => i.expires > now);
    for (const id of room.members) {
      room.joinedAt[id] ??= now;
      room.activity[id] ??= now;
      const end = room.activity[id] + idleLimit;
      const account = db.accounts.find(a => a.user.id === id);
      if (!account) continue;
      if (end < now || joined.has(id)) {
        if (end < now) account.inactiveSince = end;
        leaveRoom(room, account, Math.min(end, now));
      } else joined.add(id);
    }
    if (room.emptySince && room.emptySince + lifetime <= now) {
      (state.expired ??= {})[room.address.toLowerCase()] = true;
      state.messages = state.messages.filter(m => m.spaceId !== room.id);
    }
  }
  state.rooms = state.rooms.filter(r => !r.emptySince || r.emptySince + lifetime > now);
}

export function roomFields(input: RoomInput, rooms: Room[], current?: Room): RoomInput {
  const name = current?.name ?? input.name.trim();
  const goal = current?.goal ?? input.goal.trim();
  const category = current?.category ?? input.category;
  const { closed, capacity } = input;
  if (!current && (!name || name.length > 50)) fail(400, "Введите название до 50 символов");
  if (goal.length > 1000) fail(400, "Введите описание до 1000 символов");
  if (!Object.hasOwn(roomCategories, category)) fail(400, "Выберите категорию");
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > 50) fail(400, "Укажите от 2 до 50 мест");
  if (current && capacity < current.members.length) fail(400, "Вместимость меньше числа участников");
  const address = closed ? (current?.closed ? current.address : crypto.randomUUID()) : input.address.trim();
  if (!closed && !/^[a-z0-9-]{3,30}$/i.test(address)) fail(400, "Адрес должен содержать 3–30 латинских букв, цифр или дефисов");
  if (rooms.some(r => r !== current && r.address.toLowerCase() === address.toLowerCase()))
    fail(409, "Этот адрес комнаты уже используется");
  return { name, goal, category, capacity, address, closed };
}

// Все проверки выполняются до освобождения места и прерывания старого фокуса.
export function joinRoom(rooms: Room[], room: Room, account: LocalAccount, previousId: string | null, now: number) {
  const id = account.user.id;
  const current = rooms.find(r => r.members.includes(id));
  if (current === room) return;
  if ((current?.id ?? null) !== previousId) fail(409, "Текущая комната изменилась. Повторите переход");
  if (room.members.length >= room.capacity) fail(409, "В комнате нет свободных мест");
  if (current) leaveRoom(current, account, now);
  room.members.push(id);
  room.owner ??= id;
  room.activity[id] = room.joinedAt[id] = now;
  room.invites = room.invites.filter(i => i.recipient !== id);
  delete room.emptySince;
}

export function catalog(rooms: Room[], id: number, params: URLSearchParams) {
  const term = params.get("q")?.trim().toLowerCase() ?? "";
  const category = params.get("category");
  const offset = Math.max(0, Number(params.get("offset")) || 0);
  const items = rooms.filter(r => !r.closed && !r.excluded.includes(id)
    && (!category || category === r.category)
    && (!params.has("free") || r.members.length < r.capacity)
    && [r.name, r.address].some(s => s.toLowerCase().includes(term)));
  const sort = params.get("sort");
  if (sort === "old") items.reverse();
  if (sort === "full" || sort === "empty") {
    const sign = sort === "full" ? -1 : 1;
    items.sort((a, b) => sign * (a.members.length / a.capacity - b.members.length / b.capacity));
  }
  return items.slice(offset, offset + 20);
}
