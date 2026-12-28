const DEFAULT_SIGNED_IN_PATH = "/dashboard";

/** Reads ?next= from the current URL, allowing only same-origin paths. */
export function getPostLoginPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/")) return DEFAULT_SIGNED_IN_PATH;
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin) return DEFAULT_SIGNED_IN_PATH;
    if (url.pathname === "/login" || url.pathname === "/signup") return DEFAULT_SIGNED_IN_PATH;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_SIGNED_IN_PATH;
  }
}

export function getLoginHref(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}
