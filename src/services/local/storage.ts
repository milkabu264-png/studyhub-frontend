import { LOCAL_DATA_KEY as KEY } from "../apiMode";
import type { User } from "../../types/auth";
import type { Campfire } from "../../types/campfire";
import type { FocusSession } from "../../types/focus";
import type { Note } from "../../types/note";
import type { Task } from "../../types/task";
import { ApiRequestError } from "../apiError";
import type { LocalCommunity } from "./community";

export interface LocalAccount {
  nickname?: string;
  roomCreationTimes?: number[];
  lastRoomMessageAt?: number;
  inactiveSince?: number;
  user: User & { id: number };
  credential: { salt: string; hash: string };
  tasks: Task[];
  notes: Note[];
  focusSessions: FocusSession[];
  campfire: Campfire;
}

export interface LocalState {
  community?: LocalCommunity;
  nextId: number;
  accounts: LocalAccount[];
  tokens: Record<string, { userId: number; expiresAt: number }>;
  loginAttempts: Record<string, { failures: number; lockedUntil?: number }>;
}

let queue: Promise<unknown> = Promise.resolve();

export function fail(status: number, message: string): never {
  throw new ApiRequestError(status, message);
}

export function withLocalState<T>(action: (db: LocalState, save: () => void) => Promise<T> | T): Promise<T> {
  const run = async () => {
    const original = localStorage.getItem(KEY);
    const db: LocalState = original ? JSON.parse(original) as LocalState : {
      nextId: 1, accounts: [], tokens: {}, loginAttempts: {},
    };
    // Сохраняем идентификаторы профилей и связи из предыдущего деморежима.
    for (const account of db.accounts) {
      account.user.username ??= account.nickname ?? "study_" + account.user.id;
    }
    const save = () => {
      const next = JSON.stringify(db);
      if (next === original) return;
      try {
        localStorage.setItem(KEY, next);
      } catch {
        fail(409, "Не удалось записать данные. Проверьте свободное место в браузере.");
      }
      window.dispatchEvent(new Event("studyhub:local-write"));
    };
    const result = await action(db, save);
    save();
    return result;
  };

  if (navigator.locks) return navigator.locks.request(KEY, run);
  const next = queue.then(run);
  queue = next.catch(() => undefined);
  return next;
}
