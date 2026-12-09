// Pure helpers for the login flow (no store or network: see ensureSession in
// utils/api.ts for the session check itself).

export const LOGIN_PATH = "/login";
export const DEFAULT_AFTER_LOGIN = "/recipes/new";

/** The login page, coming back to `next` after logging in. */
export function loginUrl(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(next)}`;
}

/**
 * Where to go after logging in: `next` when it is a page of this site (path,
 * query and hash only), the default otherwise. Absolute and protocol-relative
 * addresses ("https://…", "//…", "/\…") are refused, so the login page can't
 * be used to send people to another site.
 */
export function safeRedirectPath(
  next: string | null | undefined,
  origin: string,
  fallback: string = DEFAULT_AFTER_LOGIN,
): string {
  if (!next || !next.startsWith("/") || /^\/[/\\]/.test(next)) return fallback;
  try {
    const url = new URL(next, origin);
    if (url.origin !== new URL(origin).origin) return fallback;
    if (url.pathname === LOGIN_PATH || url.pathname === `${LOGIN_PATH}/`)
      return fallback;
    // Checked again after normalising: "/.//evil.example" becomes the path
    // "//evil.example", which the browser would read as another site
    const path = url.pathname + url.search + url.hash;
    return /^\/[/\\]/.test(path) ? fallback : path;
  } catch {
    return fallback;
  }
}

/**
 * When a JWT expires (its `exp` claim, in milliseconds); null when the token
 * can't be read. The signature is not checked: that is the API's job, this
 * only avoids a request for a token that has already expired.
 */
export function jwtExpiresAt(token: string): number | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const { exp } = JSON.parse(atob(padded));
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** A token that is still valid for at least `marginMs`. */
export function isTokenFresh(
  token: string,
  now: number = Date.now(),
  marginMs: number = 30_000,
): boolean {
  const expiresAt = jwtExpiresAt(token);
  return expiresAt !== null && expiresAt - marginMs > now;
}
