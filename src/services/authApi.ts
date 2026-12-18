import { USE_LOCAL_DATA } from "./apiMode";
import { apiRequest } from "./api";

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

function exitKey(userId: number) {
  return "studyhub:exit:" + (USE_LOCAL_DATA ? "local:" : "api:") + userId;
}

export async function logout(userId: number) {
  const key = exitKey(userId);
  const body = JSON.stringify({ endedAt: new Date().toISOString(), requestId: crypto.randomUUID() });
  try { localStorage.setItem(key, body); } catch { /* Отправляем запрос даже без хранилища. */ }
  await apiRequest<void>("/auth/logout", { method: "POST", body });
  localStorage.removeItem(key);
}

export async function retryExit(userId: number) {
  const key = exitKey(userId);
  const body = localStorage.getItem(key);
  if (!body) return;
  await apiRequest<void>("/auth/finish-previous", { method: "POST", body });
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
