import { clearToken, getToken } from "@/lib/auth";
import type { Conversation, ConversationMode, Message, Token, User } from "@/lib/types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");
}

interface ValidationErrorItem {
  loc?: Array<string | number>;
  msg?: string;
}

/**
 * Turn FastAPI error payloads into a single readable string.
 * FastAPI returns `detail` as a string for HTTPException, or a list of objects for 422 validation errors.
 */
export function extractErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const v = item as ValidationErrorItem;
          const field = Array.isArray(v.loc) ? v.loc[v.loc.length - 1] : undefined;
          if (v.msg && field && field !== "body") {
            return `${String(field)}: ${v.msg}`;
          }
          if (v.msg) return v.msg;
        }
        return null;
      })
      .filter((msg): msg is string => Boolean(msg));
    if (messages.length > 0) {
      return messages.join("; ");
    }
  }
  return fallback;
}

interface ApiFetchOptions extends RequestInit {
  /** Set false for public endpoints like /auth/login so a 401 shows the form error instead of redirecting. */
  redirectOnUnauthorized?: boolean;
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { redirectOnUnauthorized = true, headers: customHeaders, ...init } = options;
  const headers = new Headers(customHeaders);

  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 401 && redirectOnUnauthorized) {
    clearToken();
    unauthorizedHandler?.();
    throw new ApiError("Your session has expired. Please sign in again.", 401);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(data, `Request failed (${response.status})`),
      response.status,
    );
  }

  return data as T;
}

export async function registerUser(email: string, password: string): Promise<User> {
  return apiFetch<User>("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    redirectOnUnauthorized: false,
  });
}

export async function loginUser(email: string, password: string): Promise<Token> {
  // OAuth2PasswordRequestForm expects application/x-www-form-urlencoded with "username" and "password".
  const formBody = new URLSearchParams({
    username: email,
    password,
  });

  return apiFetch<Token>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formBody.toString(),
    redirectOnUnauthorized: false,
  });
}

export async function fetchCurrentUser(): Promise<User> {
  return apiFetch<User>("/auth/me", {
    method: "GET",
    redirectOnUnauthorized: false,
  });
}


export async function listConversations(limit = 50, offset = 0): Promise<Conversation[]> {
  return apiFetch<Conversation[]>(`/conversations?limit=${limit}&offset=${offset}`);
}

export async function getConversation(conversationId: number): Promise<Conversation> {
  return apiFetch<Conversation>(`/conversations/${conversationId}`);
}

export async function createConversation(payload: {
  title?: string;
  mode?: ConversationMode;
}): Promise<Conversation> {
  return apiFetch<Conversation>("/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateConversation(
  conversationId: number,
  payload: { title?: string; mode?: ConversationMode },
): Promise<Conversation> {
  return apiFetch<Conversation>(`/conversations/${conversationId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteConversation(conversationId: number): Promise<void> {
  return apiFetch<void>(`/conversations/${conversationId}`, {
    method: "DELETE",
  });
}

export async function listMessages(
  conversationId: number,
  limit = 500,
  offset = 0,
): Promise<Message[]> {
  return apiFetch<Message[]>(
    `/conversations/${conversationId}/messages?limit=${limit}&offset=${offset}`,
  );
}
