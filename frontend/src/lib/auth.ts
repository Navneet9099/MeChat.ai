const TOKEN_KEY = "mechat_access_token";

// Storing JWTs in localStorage is simple for a Bearer-token SPA, but carries an XSS trade-off:
// any injected JavaScript on this origin could read localStorage, unlike an httpOnly cookie.
// That is why we strictly sanitize Markdown rendering (no raw HTML) and keep dependencies minimal.

export function getToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(TOKEN_KEY);
}
