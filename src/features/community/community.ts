import type { UserId } from "../../types/auth";
import { backendCommunity } from "../../services/communityApi";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { HubConnectionBuilder, HttpTransportType, LogLevel } from "@microsoft/signalr";
import { API_URL, ApiRequestError, apiRequest, getErrorMessage, getToken } from "../../services/api";
import useToast from "../../components/Toast/useToast";
import { USE_LOCAL_DATA, LOCAL_DATA_KEY } from "../../services/apiMode";
import type { LocalState } from "../../services/local/storage";
import type { RoomCategory } from "./roomCategories";
import type { SpaceOptions } from "./spaceOptions";

export interface Person {
  id: UserId;
  nickname: string;
  name?: string;
}

export interface Contact extends Person {
  state: "sent" | "received" | "friend";
}

export interface RoomInfo extends Omit<SpaceOptions, "category"> {
  category: RoomCategory;
  address: string;
  membershipId?: number;
  link?: string;
  invitationId?: string;
  expiresAt?: string;
  emptyUntil?: string;
  access?: string;
  id: string;
  name: string;
  goal: string;
  closed: boolean;
  memberCount: number;
  adminId: UserId | null;
  joined: boolean;
  invitedBy: string | null;
}

export interface Community {
  me: Person;
  contacts: Contact[];
  rooms: RoomInfo[];
  serverTime: string;
  inactiveSince?: number;
  nextChangeAt?: string;
  notice?: string | null;
}

export interface Participant extends Person {
  plannedSeconds: number | null;
  focusedMs: number | null;
  runningSince: string | null;
}

export interface RoomDetails {
  room: RoomInfo;
  members: Participant[];
  excluded: Person[];
  invited: UserId[];
  serverTime: string;
}

export interface Message {
  id: number;
  sender: UserId;
  nickname: string;
  body: string;
  sentAt: string;
}

export const DirectoryContext = createContext<{ data: Community; received: number } | null>(null);

export function useDirectory() {
  const directory = useContext(DirectoryContext);
  if (!directory) throw new Error("Коворкинг недоступен");
  return directory;
}

export function inviteAccess(room: RoomInfo) {
  return "?invitation=" + encodeURIComponent(room.invitationId ?? "") + "&until=" + Date.parse(room.expiresAt ?? "");
}

export function entered(id: string) {
  window.dispatchEvent(new Event("studyhub:sync-focus"));
  refresh("*");
  return roomPath(id);
}

export const communityPath = "/coworking";
export const mySpacesPath = communityPath + "/mine";
export const invitationsPath = communityPath + "/invitations";
export const linkPath = (address: string) => communityPath + "/join/" + encodeURIComponent(address);
export const friendsPath = communityPath + "/friends";
export const roomPath = (id: string) => communityPath + "/rooms/" + id;

export function get<T>(path: string) {
  return USE_LOCAL_DATA ? apiRequest<T>("/community" + path) : backendCommunity(path) as Promise<T>;
}

export function change<T = void>(path: string, method = "POST", data?: object) {
  return USE_LOCAL_DATA ? apiRequest<T>("/community" + path, { method, body: data && JSON.stringify(data) })
    : backendCommunity(path, method, data) as Promise<T>;
}

const refreshEvent = "studyhub:community";
export function refresh(topic = "community") {
  window.dispatchEvent(new CustomEvent(refreshEvent, { detail: topic }));
}

export function useConnection() {
  const [connected, setConnected] = useState(USE_LOCAL_DATA);
  useEffect(() => {
    if (USE_LOCAL_DATA) {
      const localChange = () => refresh("*");
      function anotherTab(event: StorageEvent) {
        if (event.key !== LOCAL_DATA_KEY) return;
        const before = JSON.parse(event.oldValue ?? "null") as LocalState | null;
        const after = JSON.parse(event.newValue ?? "null") as LocalState | null;
        const id = before?.tokens[getToken() ?? ""]?.userId;
        if (id) {
          for (const room of before?.community?.rooms ?? []) {
            if (room.members.includes(id) && !after?.community?.rooms.some(r => r.id === room.id && r.members.includes(id))) {
              const excluded = after?.community?.rooms.find(r => r.id === room.id)?.excluded.includes(id);
              window.dispatchEvent(new CustomEvent("studyhub:membership-ended/" + room.id, { detail: { excluded } }));
            }
          }
        }
        window.dispatchEvent(new Event("studyhub:sync-focus"));
        localChange();
      }
      window.addEventListener("storage", anotherTab);
      window.addEventListener("studyhub:local-write", localChange);
      return () => {
        window.removeEventListener("storage", anotherTab);
        window.removeEventListener("studyhub:local-write", localChange);
      };
    }
    let closed = false;
    let restarting = false;
    let retry: number;
    const token = getToken();
    const connection = new HubConnectionBuilder()
      .withUrl(API_URL + "/live", {
        // Keep the bearer token in the header, including behind the development proxy.
        transport: HttpTransportType.LongPolling,
        accessTokenFactory: () => token ?? "",
      })
      .configureLogging(LogLevel.Error)
      .build();

    function reconnect() {
      if (closed) return;
      restarting = true;
      setConnected(false);
      window.clearTimeout(retry);
      retry = window.setTimeout(start, 5000);
    }
    function start() {
      if (closed || token !== getToken()) return;
      void connection.start().then(() => {
        if (closed) return;
        if (restarting) window.dispatchEvent(new Event("studyhub:sync-focus"));
        setConnected(true);
        refresh("*");
      }, reconnect);
    }
    connection.on("Changed", (topic: string) => {
      refresh(topic);
      if (topic.startsWith("membership-ended/")) {
        window.dispatchEvent(new Event("studyhub:sync-focus"));
        window.dispatchEvent(new Event("studyhub:" + topic));
        refresh("community");
      }
    });
    connection.onclose(reconnect);
    retry = window.setTimeout(start, 0);
    const fallback = window.setInterval(() => {
      if (!document.hidden) refresh("*");
    }, 30000);
    const onVisible = () => { if (!document.hidden) refresh("*"); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      window.clearTimeout(retry);
      window.clearInterval(fallback);
      document.removeEventListener("visibilitychange", onVisible);
      void connection.stop();
    };
  }, []);
  return connected;
}

// Ignore responses for an earlier room, search or dialog after the user switches context.
export function useResource<T>(
  path: string | (() => Promise<T>), topic: string,
  merge?: (prior: T | undefined, data: T) => T,
  fallback = "Не удалось загрузить данные. Проверьте подключение.",
) {
  const [result, setResult] = useState<{ path: typeof path; data?: T; error?: string; received: number }>();
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const data = typeof path === "string" ? await get<T>(path) : await path();
      if (sequence.current !== current) return;
      const received = Date.now();
      setResult(previous => ({
        path, received,
        data: merge ? merge(previous?.path === path ? previous.data : undefined, data) : data,
      }));
    } catch (e) {
      if (sequence.current !== current) return;
      const error = getErrorMessage(e, fallback);
      const clear = e instanceof ApiRequestError && [401, 403, 404, 410].includes(e.status);
      setResult(previous => !clear && previous?.path === path
        ? { ...previous, error }
        : { path, error, received: Date.now() });
    }
  }, [path, merge, fallback]);
  useEffect(() => {
    sequence.current++;
    const timer = window.setTimeout(reload, 0);
    function onRefresh(event: Event) {
      const key = (event as CustomEvent<string>).detail;
      if (key === "*" || key === topic) void reload();
    }
    window.addEventListener(refreshEvent, onRefresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(refreshEvent, onRefresh);
    };
  }, [reload, topic]);
  const active = result?.path === path ? result : undefined;
  return { data: active?.data, error: active?.error, received: active?.received ?? 0, reload };
}

export function useRoomClock(serverTime: string, received: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  return Date.parse(serverTime) + Math.max(0, now - received);
}

export function useAction(inline = false, fallback = "Не удалось выполнить действие. Повторите попытку.") {
  const [error, setError] = useState("");
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function run(action: () => Promise<void>, success?: string) {
    if (pending.current) return;
    pending.current = true;
    setError("");
    setBusy(true);
    try {
      await action();
      if (success) toast(success);
    } catch (e) {
      const message = getErrorMessage(e, fallback);
      if (inline) setError(message);
      else toast(message, "error");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, run, error };
}
