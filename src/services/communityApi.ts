import type { Community, Contact, Message, Participant, Person, RoomDetails, RoomInfo } from "../features/community/community";
import { roomCategories, type RoomCategory } from "../features/community/roomCategories";
import type { User } from "../types/auth";
import { ApiRequestError, apiRequest } from "./api";

interface Profile {
  id: string;
  username: string;
  name: string;
}

interface FriendLists {
  friends: Profile[];
  incoming: Profile[];
  outgoing: Profile[];
}

interface RoomCard {
  id: number;
  name: string;
  description: string | null;
  category: string;
  isPrivate: boolean;
  capacity: number;
  occupied: number;
  ownerId: string | null;
}

interface RoomView {
  room: RoomCard;
  membershipId: number | null;
  link: string | null;
  participants: { user: Profile; focusedMs: number | null; runningSince: string | null; serverTime: string }[];
  messages: { author: Profile; text: string; sentAt: string }[];
}

interface CurrentRoom {
  notice: string | null;
  room: RoomView | null;
}

interface Invitation {
  id: number;
  expiresAt: string;
  sender: Profile;
  room: RoomCard;
  serverTime: string;
}

const categoryKeys = Object.keys(roomCategories) as RoomCategory[];
const person = (profile: Profile): Person => ({ id: profile.id, nickname: profile.username, name: profile.name });
const contacts = (profiles: Profile[], state: Contact["state"]): Contact[] =>
  profiles.map(profile => ({ ...person(profile), state }));

function card(room: RoomCard): RoomInfo {
  return {
    id: String(room.id),
    name: room.name,
    goal: room.description ?? "",
    category: categoryKeys.find(key => roomCategories[key] === room.category) ?? "other",
    closed: room.isPrivate,
    capacity: room.capacity,
    memberCount: room.occupied,
    adminId: room.ownerId,
    address: "",
    joined: false,
    invitedBy: null,
  };
}

function details(view: RoomView): RoomDetails {
  const members: Participant[] = view.participants.map(member => ({
    ...person(member.user),
    plannedSeconds: member.focusedMs === null ? null : 12 * 60 * 60,
    focusedMs: member.focusedMs,
    runningSince: member.runningSince,
  }));
  return {
    room: { ...card(view.room), joined: view.membershipId !== null,
      membershipId: view.membershipId ?? undefined, link: view.link ?? undefined,
      address: view.link?.split("/").at(-1) ?? "" },
    members,
    excluded: [],
    invited: [],
    serverTime: view.participants[0]?.serverTime ?? new Date().toISOString(),
  };
}

function request<T>(path: string, method = "GET", data?: object) {
  return apiRequest<T>(path, { method, body: data === undefined ? undefined : JSON.stringify(data) });
}

async function directory(): Promise<Community> {
  const [me, lists, current, invites] = await Promise.all([
    request<User>("/auth/me"),
    request<FriendLists>("/friends"),
    request<CurrentRoom>("/rooms/current"),
    request<Invitation[]>("/rooms/invitations"),
  ]);
  const rooms = invites.map(invite => ({ ...card(invite.room), invitationId: String(invite.id),
    expiresAt: invite.expiresAt, invitedBy: invite.sender.username }));
  return {
    me: { id: me.id, name: me.name, nickname: me.username },
    contacts: [...contacts(lists.friends, "friend"), ...contacts(lists.incoming, "received"),
      ...contacts(lists.outgoing, "sent")],
    rooms: current.room ? [details(current.room).room, ...rooms] : rooms,
    serverTime: invites[0]?.serverTime ?? new Date().toISOString(), notice: current.notice,
  };
}

function roomLink(address: string) {
  return window.location.origin + "/rooms/" + encodeURIComponent(address);
}

function viewRoom(id: string, params: URLSearchParams) {
  const invitation = params.get("invitation");
  const address = params.get("address");
  if (invitation) return request<RoomView>("/rooms/invitations/" + invitation + "/open", "POST");
  if (address) return request<RoomView>("/rooms/open", "POST", { url: roomLink(address) });
  return request<RoomView>("/rooms/" + id);
}

export async function backendCommunity(path: string, method = "GET", data?: object): Promise<unknown> {
  const [pathname, search] = path.split("?");
  const [, resource, id, action, target] = pathname.split("/");
  const params = new URLSearchParams(search);
  if (!resource) return directory();
  if (resource === "search") {
    const username = encodeURIComponent(params.get("q") ?? "");
    return person(await request<Profile>("/friends/search?username=" + username));
  }
  if (resource === "friends") {
    const friend = "/friends/" + id;
    const pending = "/friends/requests/" + id;
    if (method === "GET" && !action) return person(await request<Profile>(friend));
    if (action === "accept") return request(pending + "/accept", "POST");
    if (action) throw new ApiRequestError(404, "Раздел недоступен");
    if (method === "POST") return request(pending, "POST");
    if (method === "DELETE") return request(params.get("accepted") === "true" ? friend : pending, "DELETE");
  }
  if (resource !== "spaces") throw new ApiRequestError(404, "Раздел недоступен");

  if (!id && method === "GET") {
    const query = encodeURIComponent(params.get("q") ?? "");
    const rooms = new Map<number, RoomCard>();
    for (let page = 1; ; page++) {
      const result = await request<{ items: RoomCard[]; total: number }>("/rooms?page=" + page + "&query=" + query);
      for (const room of result.items) rooms.set(room.id, room);
      if (result.items.length < 20 || page * 20 >= result.total) break;
    }
    return [...rooms.values()].map(card);
  }
  if (id === "link") return details(await viewRoom("", new URLSearchParams({ address: action }))).room;

  const room = "/rooms/" + id;
  const input = data as { capacity?: number; closed?: boolean; address?: string; name?: string; goal?: string;
    category?: RoomCategory; body?: string; previousMembershipId?: number } | undefined;
  if ((!id && method === "POST") || (!action && method === "PUT")) {
    const settings = { capacity: input?.capacity, isPrivate: input?.closed, address: input?.address };
    if (id) return request(room, "PUT", settings);
    const created = await request<RoomView>("/rooms", "POST", {
      ...settings, name: input?.name, description: input?.goal,
      category: roomCategories[input?.category ?? "other"], previousMembershipId: input?.previousMembershipId,
    });
    return String(created.room.id);
  }
  if (!action) return details(await viewRoom(id, params));
  if (action === "join") {
    const invitation = params.get("invitation");
    const address = params.get("address");
    const previous = input?.previousMembershipId;
    return request(room + "/join" + (previous === undefined ? "" : "?previousMembershipId=" + previous),
      "POST", { invitationId: invitation ? Number(invitation) : null, url: address ? roomLink(address) : null });
  }
  if (action === "leave") return request(room + "/leave", "POST");
  if (action === "owner") return request(room + "/owner/" + target, "POST");
  if (action === "members") return request(room + "/members/" + target, "DELETE");
  if (action === "invite") return request("/rooms/invite/" + target, "POST");
  if (action === "invitation") return request("/rooms/invitations/" + params.get("invitation"), "DELETE");
  if (action === "messages") {
    if (method === "POST") return request(room + "/messages", "POST", { text: input?.body });
    const view = await viewRoom(id, params);
    return view.messages.map(({ author, text, sentAt }, index): Message => ({
      id: index + 1, sender: author.id, nickname: author.username, body: text, sentAt,
    }));
  }
  throw new ApiRequestError(404, "Операция недоступна");
}
