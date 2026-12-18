import { ROOM_MESSAGE_LIMIT } from "../../features/community/chatLimits";
import type { Message, Person, RoomInfo } from "../../features/community/community";
import { catalog, joinRoom, leaveRoom, lifetime, nextChange, roomFields, type Room, type RoomInput } from "./rooms";
import { expire } from "./focus";
import { fail, type LocalAccount, type LocalState } from "./storage";

type Pair = { sender: number; recipient: number };
interface StoredMessage extends Omit<Message, "nickname" | "sender"> {
  sender: number;
  nonce: string;
  recipient?: number;
  spaceId?: string;
}
export interface LocalCommunity {
  contacts: (Pair & { accepted: boolean })[];
  rooms: Room[];
  expired?: Record<string, boolean>;
  messages: StoredMessage[];
}

const between = (a: number, b: number) => (pair: { sender: number; recipient?: number }) =>
  (pair.sender === a && pair.recipient === b) || (pair.sender === b && pair.recipient === a);

function person(account: LocalAccount): Person {
  return { id: account.user.id, nickname: account.user.username, name: account.user.name };
}

export function removeProfile(db: LocalState, id: number) {
  const state = db.community;
  if (!state) return;
  state.contacts = state.contacts.filter(c => c.sender !== id && c.recipient !== id);
  state.messages = state.messages.filter(m => m.sender !== id && m.recipient !== id);
  for (const room of state.rooms) {
    const account = db.accounts.find(a => a.user.id === id);
    if (account) leaveRoom(room, account, Date.now());
    room.excluded = room.excluded.filter(i => i !== id);
    room.invites = room.invites.filter(i => i.sender !== id && i.recipient !== id);
  }
}

// A single browser profile owns the shared demo data. Every tab signs in independently.
export function communityRequest(
  db: LocalState, account: LocalAccount, url: URL, method: string, readBody: <T>() => T,
) {
  const state: LocalCommunity = db.community ??= { contacts: [], rooms: [], messages: [] };
  const id = account.user.id;
  const now = Date.now();
  const params = url.searchParams;
  const [section, key, action, target] = url.pathname.split("/").slice(2);
  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const lookup = (uid: number) => db.accounts.find(a => a.user.id === uid) ?? fail(404, "Пользователь не найден");
  const profile = (uid: number) => person(lookup(uid));
  const contact = (uid: number) => state.contacts.find(between(id, uid));
  const info = (r: Room): RoomInfo => {
    const invitation = r.invites.find(i => i.recipient === id);
    return {
      id: r.id, name: r.name, goal: r.goal, closed: r.closed, memberCount: r.members.length,
      adminId: r.owner ?? 0, joined: r.members.includes(id), capacity: r.capacity, category: r.category,
      address: r.closed && !r.members.includes(id) ? "" : r.address,
      invitationId: invitation?.id, expiresAt: invitation && new Date(invitation.expires).toISOString(),
      emptyUntil: r.emptySince ? new Date(r.emptySince + lifetime).toISOString() : undefined,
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
    if (!body.trim()) fail(400, "Введите сообщение");
    if (body.length > ("spaceId" in to ? ROOM_MESSAGE_LIMIT : 2000)) fail(400, "Сообщение слишком длинное");
    if (state.messages.some(m => m.nonce === nonce && m.sender === id)) return;
    if ("spaceId" in to) {
      if (account.lastRoomMessageAt && now - account.lastRoomMessageAt < 5000)
        fail(429, "Можно отправлять одно сообщение в 5 секунд");
      account.lastRoomMessageAt = now;
      state.rooms.find(r => r.id === to.spaceId)!.activity[id] = now;
    }
    state.messages.push({ id: db.nextId++, sender: id, ...to, nonce, body: body.trim(), sentAt: new Date().toISOString() });
  }

  if (!section) {
    return {
      nextChangeAt: nextChange(state.rooms),
      me: person(account), serverTime: new Date(now).toISOString(), inactiveSince: account.inactiveSince,
      contacts: state.contacts.filter(c => c.sender === id || c.recipient === id).map(c => ({
        ...profile(c.sender === id ? c.recipient : c.sender),
        state: c.accepted ? "friend" : c.sender === id ? "sent" : "received",
      })),
      rooms: state.rooms.filter(r => r.members.includes(id) || r.invites.some(i => i.recipient === id)).map(info),
    };
  }
  if (section === "search") {
    const term = query.replace(/^@/, "");
    return db.accounts.map(person).find(p => p.nickname.toLowerCase() === term)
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
      if (link.accepted) return;
      const atLimit = (uid: number) => state.contacts.filter(c =>
        c.accepted && (c.sender === uid || c.recipient === uid)).length >= 50;
      if (atLimit(id) || atLimit(peer)) fail(409, "Не удалось принять запрос. Достигнут лимит в 50 друзей");
      link.accepted = true;
    } else if (method === "DELETE") {
      if (!link || link.accepted !== (url.searchParams.get("accepted") === "true"))
        fail(409, "Статус дружбы изменился");
      state.contacts = state.contacts.filter(c => c !== link);
    } else {
      if (link) fail(409, "Проверьте список друзей и заявок");
      state.contacts.push({ sender: id, recipient: peer, accepted: false });
    }
    return;
  }

  if (section !== "spaces") fail(404, "Раздел недоступен");
  if (!key && method === "GET") return catalog(state.rooms, id, params).map(info);
  if (!key && method === "POST") {
    if (state.rooms.some(r => r.owner === id)) fail(409, "У вас уже есть активная комната");
    const last = account.roomCreationTimes?.at(-1);
    if (last && now - last < 60_000) fail(429, "Создать комнату можно не чаще одного раза в минуту");
    const input = readBody<RoomInput & { previousId: string | null }>();
    const room: Room = { ...roomFields(input, state.rooms), id: crypto.randomUUID(), members: [],
      invites: [], excluded: [], activity: {}, joinedAt: {} };
    joinRoom(state.rooms, room, account, input.previousId, now);
    state.rooms.unshift(room);
    account.roomCreationTimes = [now];
    return room.id;
  }
  if (key === "link") {
    const address = action?.toLowerCase();
    const found = state.rooms.find(r => r.address.toLowerCase() === address);
    if (!found) fail(404, state.expired?.[address] === true ? "Комната завершила работу" : "По этой ссылке комната недоступна");
    if (found.excluded.includes(id)) fail(403, "Владелец исключил вас из комнаты");
    return info(found);
  }
  const room = state.rooms.find(r => r.id === key);
  if (!room) fail(404, "Комната завершила работу");
  if (room.excluded.includes(id)) fail(403, "Владелец исключил вас из комнаты");
  const card = info(room);
  const admin = card.adminId === id;
  const invitation = params.get("invitation");
  const address = params.get("address");
  if (invitation && invitation !== card.invitationId) {
    fail(403, Number(params.get("until")) <= now ? "Срок действия приглашения истёк" : "Приглашение больше недействительно");
  }
  if (address && address.toLowerCase() !== room.address.toLowerCase()) fail(403, "По этой ссылке комната недоступна");
  if (!card.joined && room.closed && !invitation && !address && !(card.invitationId && method === "GET")) fail(403, "Для входа нужна ссылка или приглашение");
  if (action === "invitation" && method === "DELETE" && invitation) {
    room.invites = room.invites.filter(i => i.id !== invitation);
    return;
  }
  if (action === "join" && method === "POST") {
    joinRoom(state.rooms, room, account, readBody<{ previousId: string | null }>().previousId, now);
    return;
  }
  if (action === "messages" && method === "GET") return chat({ spaceId: key });
  if (!action && method === "GET") {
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
  if (!card.joined) fail(403, "Вступите в комнату");
  if (action === "messages") return chat({ spaceId: key });
  const peer = Number(target);
  if (action === "invite") {
    if (!contact(peer)?.accepted) fail(403, "Приглашать можно только друзей");
    if (room.members.includes(peer)) fail(409, "Пользователь уже в комнате");
    if (room.excluded.includes(peer)) fail(403, "Этого пользователя нельзя пригласить в комнату");
    if (!room.invites.some(i => i.recipient === peer)) {
      room.invites.push({ id: crypto.randomUUID(), sender: id, recipient: peer, expires: now + lifetime });
    }
    return;
  }
  if (!admin && !(action === "members" && id === peer)) fail(403, "Доступно только владельцу");
  if (action === "members" && method === "DELETE") {
    if (!room.members.includes(peer)) fail(404, "Участник уже вышел");
    leaveRoom(room, lookup(peer), now, peer !== id);
  } else if (action === "owner" && method === "PUT") {
    if (!room.members.includes(peer)) fail(404, "Участник уже вышел");
    room.owner = peer;
  } else if (!action && method === "PUT") {
    Object.assign(room, roomFields(readBody<RoomInput>(), state.rooms, room));
  } else fail(404, "Действие недоступно");
}
