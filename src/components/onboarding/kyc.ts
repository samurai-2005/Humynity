import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthHeaders } from "@/components/auth/api-headers";

export type PayoutMethod = "bank" | "upi";

export interface KycValues {
  /** Null when the PAN on file is already verified. */
  panNumber: string | null;
  payoutMethod: PayoutMethod;
  details:
    | { accountName: string; accountNumber: string; ifsc: string }
    | { accountName: string; upiId: string };
}

async function postKyc(supabase: SupabaseClient, url: string, body: Record<string, unknown>) {
  const res = await fetch(url, {
    method: "POST",
    headers: await getAuthHeaders(supabase),
    body: JSON.stringify(body),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result?.success) {
    throw new Error(result?.error || "We couldn't save your details. Please try again.");
  }
}

/**
 * Verifies the PAN, then links the payout account. The worker row must already exist.
 * Reads the row back at the end, because verify-pan can answer "verified" without having stored it.
 */
export async function submitKyc(
  supabase: SupabaseClient,
  workerId: string,
  { panNumber, payoutMethod, details }: KycValues
): Promise<void> {
  if (panNumber) await postKyc(supabase, "/api/worker/verify-pan", { workerId, panNumber });
  // The PAN is left out on purpose: payout-setup keeps the one that was just verified.
  await postKyc(supabase, "/api/worker/payout-setup", { workerId, payoutMethod, details });

  const { data, error } = await supabase
    .from("workers")
    .select("is_pan_verified, razorpay_fund_account_id")
    .eq("worker_id", workerId)
    .maybeSingle();
  if (error || !data) throw new Error("Your details were sent, but we couldn't confirm them. Please try again.");
  if (!data.is_pan_verified) throw new Error("Your PAN couldn't be verified. Check it and try again.");
  if (!data.razorpay_fund_account_id) throw new Error("Your payout account wasn't confirmed. Please try again.");
}
