/** Supabase returns plain objects for database errors, so `instanceof Error` is not enough. */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const { message } = err;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}
