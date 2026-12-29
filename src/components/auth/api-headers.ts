import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * JSON request headers carrying the signed-in user's access token.
 * Without a session the token is left out, so the API answers with its own 401 message.
 */
export async function getAuthHeaders(supabase: SupabaseClient): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return {
    "Content-Type": "application/json",
    ...(session && { Authorization: `Bearer ${session.access_token}` }),
  };
}
