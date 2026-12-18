import type { UserId } from "../types/auth";
import { USE_LOCAL_DATA } from "./apiMode";
import { ApiRequestError, apiRequest } from "./api";
import { getActiveFocusSession } from "./focusApi";

import type {
  AuthResponse,
  ChangePasswordRequest,
  DeleteAccountRequest,
  LoginRequest,
  RegisterRequest,
  UpdateAccountRequest,
  User,
} from "../types/auth.ts";

export function register(
  data: RegisterRequest,
) {
  return apiRequest<AuthResponse>(
    "/auth/register",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

export function login(
  data: LoginRequest,
) {
  return apiRequest<AuthResponse>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

//кто вошёл — по сохранённому токену (при открытии приложения)
export function getCurrentUser() {
  return apiRequest<User>(
    "/auth/me",
  );
}

function exitKey(userId: UserId) {
  return "studyhub:exit:" + (USE_LOCAL_DATA ? "local:" : "api:") + userId;
}

export async function logout(userId: UserId) {
  const key = exitKey(userId);
  const endedAt = new Date().toISOString();
  let body: string | undefined;
  if (USE_LOCAL_DATA) {
    body = JSON.stringify({ endedAt, requestId: crypto.randomUUID() });
  } else {
    const [session, current] = await Promise.all([
      getActiveFocusSession().catch(() => undefined),
      apiRequest<{ room: { membershipId: number } | null }>("/rooms/current").catch(() => undefined),
    ]);
    const membershipId = current?.room?.membershipId;
    if (session?.id || membershipId) body = JSON.stringify({ endedAt, sessionId: session?.id, membershipId });
  }
  try { if (body) localStorage.setItem(key, body); } catch { /* Отправляем запрос даже без хранилища. */ }
  await apiRequest<void>("/auth/logout", { method: "POST", body: USE_LOCAL_DATA ? body : undefined });
  localStorage.removeItem(key);
}

export async function retryExit(userId: UserId) {
  const key = exitKey(userId);
  const body = localStorage.getItem(key);
  if (!body) return;
  try {
    await apiRequest<void>(USE_LOCAL_DATA ? "/auth/finish-previous" : "/auth/logout/retry", { method: "POST", body });
  } catch (error) {
    if (!(error instanceof ApiRequestError) || ![400, 409].includes(error.status)) throw error;
  }
  if (localStorage.getItem(key) === body) localStorage.removeItem(key);
}

export function updateAccount(
  data: UpdateAccountRequest,
) {
  return apiRequest<User>(
    "/account",
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

export function changePassword(
  data: ChangePasswordRequest,
) {
  return apiRequest<void>(
    "/account/password",
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

export function deleteAccount(
  data: DeleteAccountRequest,
) {
  return apiRequest<void>(
    "/account",
    {
      method: "DELETE",
      body: JSON.stringify(data),
    },
  );
}
