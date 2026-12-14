import type { Message, Person, RoomInfo } from "../../features/community/community";
import { ROOM_MESSAGE_LIMIT } from "../../features/community/chatLimits";
import { capacityOf, categories, formats, isFull, validCapacity, MAX_CAPACITY, MIN_CAPACITY, type SpaceOptions } from "../../features/community/spaceOptions";
import { FOCUS_MAX_SECONDS, FOCUS_MIN_SECONDS } from "../../types/focus";
import { expire, leaveFocus } from "./focus";
import { fail, type LocalAccount, type LocalState } from "./storage";

type Pair = { sender: number; recipient: number };
type RoomFields = Pick<RoomInfo, "name" | "goal" | "closed"> & SpaceOptions;
interface Room extends RoomFields {
  id: string;
  members: number[];
  excluded: number[];
  invites: Pair[];
}
interface StoredMessage extends Omit<Message, "nickname"> {
  nonce: string;
  recipient?: number;
  spaceId?: string;
}
export interface LocalCommunity {
  contacts: (Pair & { accepted: boolean })[];
  rooms: Room[];
  messages: StoredMessage[];
}

const between = (a: number, b: number) => (pair: { sender: number; recipient?: number }) =>
  (pair.sender === a && pair.recipient === b) || (pair.sender === b && pair.recipient === a);

function person(account: LocalAccount): Person {
  return { id: account.user.id, nickname: account.nickname ?? "study_" + account.user.id };
}

function pruneRooms(state: LocalCommunity) {
  state.rooms = state.rooms.filter(r => r.members.length);
  const kept = new Set(state.rooms.map(r => r.id));
  state.messages = state.messages.filter(m => !m.spaceId || kept.has(m.spaceId));
}

export function removeProfile(db: LocalState, id: number) {
  const state = db.community;
  if (!state) return;
  state.contacts = state.contacts.filter(c => c.sender !== id && c.recipient !== id);
  state.messages = state.messages.filter(m => m.sender !== id && m.recipient !== id);
  for (const room of state.rooms) {
    room.members = room.members.filter(i => i !== id);
    room.excluded = room.excluded.filter(i => i !== id);
    room.invites = room.invites.filter(i => i.sender !== id && i.recipient !== id);
  }
  pruneRooms(state);
}

function roomFields(input: RoomFields, members = 1) {
  const name = input.name.trim();
  const goal = input.goal.trim();
  if (!name || name.length > 80) fail(400, "Введите название до 80 символов");
  if (!goal || goal.length > 200) fail(400, "Введите цель до 200 символов");
  const { category = "other", capacity, format, focusMinutes } = input;
  if (!Object.hasOwn(categories, category)) fail(400, "Выберите категорию");
  if (!validCapacity(capacity)) fail(400, `Укажите от ${MIN_CAPACITY} до ${MAX_CAPACITY} мест`);
  if (capacity < members) fail(409, "Вместимость не может быть меньше числа участников");
  if (format && !Object.hasOwn(formats, format)) fail(400, "Выберите формат занятий");
  if (focusMinutes != null && (!Number.isInteger(focusMinutes) || focusMinutes * 60 < FOCUS_MIN_SECONDS || focusMinutes * 60 > FOCUS_MAX_SECONDS))
    fail(400, "Укажите время фокуса от 1 до 720 минут");
  return { name, goal, closed: input.closed, category, capacity, format, focusMinutes };
}

// A single browser profile owns the shared demo data. Every tab signs in independently.
export function communityRequest(
  db: LocalState, account: LocalAccount, url: URL, method: string, readBody: <T>() => T,
) {
  const state: LocalCommunity = db.community ??= { contacts: [], rooms: [], messages: [] };
  const id = account.user.id;
  const [section, key, action, target] = url.pathname.split("/").slice(2);
  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const lookup = (uid: number) => db.accounts.find(a => a.user.id === uid) ?? fail(404, "Пользователь не найден");
  const profile = (uid: number) => person(lookup(uid));
  const contact = (uid: number) => state.contacts.find(between(id, uid));
  const info = (r: Room): RoomInfo => {
    const invitation = r.invites.find(i => i.recipient === id);
    return {
      id: r.id, name: r.name, goal: r.goal, closed: r.closed, memberCount: r.members.length,
      category: r.category ?? "other", capacity: capacityOf(r), format: r.format, focusMinutes: r.focusMinutes,
      adminId: r.members[0], joined: r.members.includes(id),
      invitedBy: invitation ? profile(invitation.sender).nickname : null,
    };
  };

  function chat(to: { recipient: number } | { spaceId: string }) {
    if (method === "GET") {
      const before = Number(url.searchParams.get("before") ?? Infinity);
      const matches = "recipient" in to ? between(id, to.recipient) : (m: StoredMessage) => m.spaceId === to.spaceId;
      return state.messages.filter(m => m.id < before && matches(m)).slice(-50)
        .map(m => ({ ...m, nickname: profile(m.sender).nickname }));
    }
    const { body, nonce } = readBody<{ body: string; nonce: string }>();
    const limit = "spaceId" in to ? ROOM_MESSAGE_LIMIT : 2000;
    if (!body.trim() || body.length > limit) fail(400, `Введите сообщение до ${limit} символов`);
    if (state.messages.some(m => m.nonce === nonce && m.sender === id)) return;
    if ("spaceId" in to) {
      const now = Date.now();
      const remaining = (account.lastRoomMessageAt ?? 0) + 5000 - now;
      if (remaining > 0) fail(429, `Следующее сообщение можно отправить через ${Math.ceil(remaining / 1000)} с.`);
      account.lastRoomMessageAt = now;
    }
    state.messages.push({ id: db.nextId++, sender: id, ...to, nonce, body: body.trim(), sentAt: new Date().toISOString() });
  }

  if (!section) {
    return {
      me: person(account),
      contacts: state.contacts.filter(c => c.sender === id || c.recipient === id).map(c => ({
        ...profile(c.sender === id ? c.recipient : c.sender),
        state: c.accepted ? "friend" : c.sender === id ? "sent" : "received",
      })),
      rooms: state.rooms.filter(r => r.members.includes(id) || r.invites.some(i => i.recipient === id)).map(info),
    };
  }
  if (section === "nickname") {
    const nick = readBody<{ nickname: string }>().nickname.trim().replace(/^@/, "");
    if (!/^[a-zа-яё][a-zа-яё0-9_]{2,23}$/i.test(nick)) fail(400, "Введите корректный ник");
    if (/^study_[0-9]+$/i.test(nick) && nick !== "study_" + id) fail(409, "Ник зарезервирован");
    if (db.accounts.some(a => a.user.id !== id && person(a).nickname.toLowerCase() === nick.toLowerCase()))
      fail(409, "Ник уже занят");
    account.nickname = nick;
    return;
  }
  if (section === "search") {
    const term = query.replace(/^[@#]/, "");
    return db.accounts.map(person).find(p => String(p.id) === term || p.nickname.toLowerCase() === term)
      ?? fail(404, "Пользователь не найден");
  }
  if (section === "friends") {
    const peer = Number(key);
    lookup(peer);
    if (peer === id) fail(400, "Это ваш профиль");
    const link = contact(peer);
    if (action === "messages") {
      if (!link?.accepted) fail(403, "Доступно только друзьям");
      return chat({ recipient: peer });
    }
    if (action === "accept") {
      if (!link || link.recipient !== id) fail(404, "Заявка уже отозвана");
      link.accepted = true;
    } else if (method === "DELETE") {
      if (!link || link.accepted !== (url.searchParams.get("accepted") === "true"))
        fail(409, "Статус дружбы изменился");
      state.contacts = state.contacts.filter(c => c !== link);
      for (const r of state.rooms) r.invites = r.invites.filter(i => !between(id, peer)(i));
    } else {
      if (link) fail(409, "Проверьте список друзей и заявок");
      state.contacts.push({ sender: id, recipient: peer, accepted: false });
    }
    return;
  }

  if (section !== "spaces") fail(404, "Раздел недоступен");
  if (!key && method === "GET") {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    return state.rooms.filter(r => !r.closed && !r.excluded.includes(id)
      && (r.name + " " + r.goal).toLowerCase().includes(query)).slice(offset, offset + 30).map(info);
  }
  if (!key && method === "POST") {
    const fields = roomFields(readBody<RoomFields>());
    const now = Date.now();
    const times = (account.roomCreationTimes ?? []).filter(t => now - t < 60000);
    if (times.length >= 5) fail(429, "Создано 5 групп за минуту. Повторите через " + Math.ceil((times[0] + 60000 - now) / 1000) + " с.");
    account.roomCreationTimes = [...times, now];
    const roomId = crypto.randomUUID();
    state.rooms.unshift({ ...fields, id: roomId, members: [id], invites: [], excluded: [] });
    return roomId;
  }
  const room = state.rooms.find(r => r.id === key);
  if (!room || room.excluded.includes(id)) fail(404, "Пространство недоступно");
  const card = info(room);
  const admin = card.adminId === id;
  if (!card.joined && room.closed && !card.invitedBy) fail(403, "Для входа нужно приглашение друга");
  if (action === "join" || action === "invitation") {
    if (action === "join" && !card.joined && isFull(card)) fail(409, "В комнате нет свободных мест");
    room.invites = room.invites.filter(i => i.recipient !== id);
    if (action === "join" && !card.joined) room.members.push(id);
    return;
  }
  if (!action && method === "GET") {
    const now = Date.now();
    const members = room.members.map(uid => {
      const owner = lookup(uid);
      expire(owner, now);
      const timer = owner.focusSessions.find(s => s.spaceId === key && s.status === "active");
      return { ...person(owner), plannedSeconds: timer?.plannedSeconds ?? null,
        focusedMs: timer?.focusedMs ?? null, runningSince: timer?.runningSince ?? null };
    });
    return { room: card, members, serverTime: new Date(now).toISOString(),
      excluded: admin ? room.excluded.map(profile) : [],
      invited: room.invites.filter(i => i.sender === id).map(i => i.recipient) };
  }
  if (!card.joined && !(action === "messages" && method === "GET")) fail(403, "Вступите в пространство");
  if (action === "messages") return chat({ spaceId: key });
  const peer = Number(target);
  if (action === "invite") {
    if (isFull(card)) fail(409, "В комнате нет свободных мест");
    if (!contact(peer)?.accepted) fail(403, "Приглашать можно только друзей");
    if (room.members.includes(peer) || room.excluded.includes(peer) || room.invites.some(i => i.recipient === peer))
      fail(409, "Пользователь уже приглашён или доступ ограничен");
    room.invites.push({ sender: id, recipient: peer });
    return;
  }
  if (!admin && !(action === "members" && id === peer)) fail(403, "Доступно только администратору");
  if (action === "members") {
    if (!room.members.includes(peer)) fail(404, "Участник уже вышел");
    leaveFocus(lookup(peer), key);
    room.members = room.members.filter(uid => uid !== peer);
    room.invites = room.invites.filter(i => i.sender !== peer);
    if (peer !== id) room.excluded.push(peer);
    pruneRooms(state);
  } else if (action === "excluded") {
    room.excluded = room.excluded.filter(uid => uid !== peer);
  } else if (method === "PUT") {
    const fields = roomFields(readBody<RoomFields>(), room.members.length);
    Object.assign(room, fields, { closed: room.closed });
  } else fail(404, "Действие недоступно");
}
