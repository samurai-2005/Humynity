export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HU";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Returns null for a missing or zero rating, which the UI shows as "New". */
export function parseRating(value: number | string | null | undefined): number | null {
  const rating = Number(value);
  return Number.isFinite(rating) && rating > 0 ? rating : null;
}

/** Reads an array column that may arrive as an array or as a JSON string. */
export function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
}

/** Formats seconds as MM:SS, or HH:MM:SS from one hour up. */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const parts = [Math.floor((safe % 3600) / 60), safe % 60];
  if (safe >= 3600) parts.unshift(Math.floor(safe / 3600));
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}
