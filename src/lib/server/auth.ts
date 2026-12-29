import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createClient, type User } from "@supabase/supabase-js";

/** Service-role client. Bypasses row-level security, so every route must do its own ownership checks. */
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

/** The signed-in user, from a Bearer token or the Supabase session cookie. */
export async function getAuthenticatedUser(req: Request): Promise<User | null> {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && data?.user) return data.user;
    }
  }

  try {
    const cookieStore = await cookies();
    for (const c of cookieStore.getAll()) {
      if (/^sb-.*-auth-token$/.test(c.name) && c.value) {
        const raw = c.value.startsWith("base64-")
          ? Buffer.from(c.value.slice(7), "base64").toString("utf8")
          : c.value;
        const parsed = JSON.parse(raw);
        const token = Array.isArray(parsed) ? parsed[0] : parsed?.access_token;
        if (typeof token === "string" && token) {
          const { data, error } = await supabaseAdmin.auth.getUser(token);
          if (!error && data?.user) return data.user;
        }
      }
    }
  } catch {
    // Ignore malformed cookies
  }

  return null;
}

/** Constant-time comparison. An empty or missing expected value never matches. */
export function secretsMatch(received: string | null | undefined, expected: string | undefined): boolean {
  if (!received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checks a hex HMAC-SHA256 signature, as Razorpay sends them. */
export function hmacMatches(payload: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  return secretsMatch(signature, createHmac("sha256", secret).update(payload).digest("hex"));
}

/** Server-to-server calls, such as a scheduled job that moves searches on. */
export function isInternalRequest(req: Request): boolean {
  return secretsMatch(req.headers.get("x-internal-secret"), process.env.INTERNAL_API_SECRET);
}

export function errorMessage(err: unknown, fallback = "Internal Server Error"): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message || fallback;
  }
  return fallback;
}
