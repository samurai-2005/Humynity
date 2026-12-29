import "server-only";
import { supabaseAdmin } from "@/lib/server/auth";
import { isRazorpayTestMode, razorpayRequest } from "@/lib/server/razorpay";

/** RazorpayX's public sample account. Only usable with test keys. */
const TEST_ACCOUNT_NUMBER = "2323230032948293";

/**
 * One key per gig, so a repeated request can never pay twice. Razorpay allows 4-36 characters:
 * "gig_" plus the UUID without dashes is exactly 36.
 */
const payoutIdempotencyKey = (gigId: string) => `gig_${gigId.replace(/-/g, "")}`;

export interface PayoutOutcome {
  payout_id: string | null;
  payout_status: string;
  payout_error: string | null;
}

async function requestPayout(gig: {
  id: string;
  worker_id: string | null;
  base_budget: number | string | null;
}): Promise<PayoutOutcome> {
  const failed = (payout_error: string): PayoutOutcome => ({
    payout_id: null,
    payout_status: "failed",
    payout_error,
  });

  const { data: worker, error } = await supabaseAdmin
    .from("workers")
    .select("razorpay_fund_account_id, is_pan_verified, payout_method")
    .eq("worker_id", gig.worker_id)
    .maybeSingle();
  if (error || !worker) return failed(error?.message ?? "Specialist record not found.");
  if (!worker.razorpay_fund_account_id) return failed("The specialist has no linked payout account.");

  const isTestMode = isRazorpayTestMode();
  const accountNumber =
    process.env.RAZORPAYX_ACCOUNT_NUMBER || (isTestMode ? TEST_ACCOUNT_NUMBER : null);
  if (!accountNumber) return failed("RAZORPAYX_ACCOUNT_NUMBER is not configured.");

  const baseAmount = Number(gig.base_budget) || 0;
  const tdsDeduction = Math.round(baseAmount * (worker.is_pan_verified ? 0.01 : 0.05));
  const netPayoutPaise = Math.round((baseAmount - tdsDeduction) * 100);
  if (netPayoutPaise <= 0) return failed("The payout amount is zero.");

  const res = await razorpayRequest("/payouts", {
    method: "POST",
    headers: { "X-Payout-Idempotency": payoutIdempotencyKey(gig.id) },
    body: {
      account_number: accountNumber,
      fund_account_id: worker.razorpay_fund_account_id,
      amount: netPayoutPaise,
      currency: "INR",
      mode: worker.payout_method === "upi" ? "UPI" : "IMPS",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: `GIG_${gig.id.slice(0, 8)}`,
      narration: "Humynity Task Settlement",
      notes: { gig_id: gig.id, worker_id: gig.worker_id, tds_deducted_inr: String(tdsDeduction) },
    },
  });

  if (res.ok) {
    return {
      payout_id: String(res.data.id ?? ""),
      payout_status: String(res.data.status ?? "processing"),
      payout_error: null,
    };
  }
  // Test accounts often have no RazorpayX. Simulate the payout, but keep the real error visible.
  if (isTestMode) {
    return { payout_id: `pout_test_${Date.now()}`, payout_status: "simulated_test", payout_error: res.error };
  }
  return failed(res.error ?? "RazorpayX didn't accept the payout.");
}

/** Sends the payout and stores the outcome on the gig. The gig must already be marked payout_status 'pending'. */
export async function settlePayout(gig: {
  id: string;
  worker_id: string | null;
  base_budget: number | string | null;
}): Promise<PayoutOutcome> {
  const outcome = await requestPayout(gig);
  if (outcome.payout_error) console.error(`[Payout] Gig ${gig.id}:`, outcome.payout_error);
  const { error } = await supabaseAdmin.from("gigs").update(outcome).eq("id", gig.id);
  // The gig stays 'pending', which marks it for a manual check against RazorpayX.
  if (error) console.error(`[Payout] Gig ${gig.id}: outcome not saved`, outcome, error);
  return outcome;
}
