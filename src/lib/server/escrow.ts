import "server-only";
import { supabaseAdmin } from "@/lib/server/auth";
import { ensurePaymentCaptured, refundPayment } from "@/lib/server/razorpay";

export type ActivationResult =
  | { outcome: "activated" | "already_active" | "cancelled"; gigId: string; status: string }
  | { outcome: "not_found" }
  | { outcome: "failed"; gigId: string; error: string };

/**
 * Captures the payment for an order and opens the search. Checkout and the webhook both call this, in
 * any order and more than once: only the call that moves the gig out of pending_payment "activates" it.
 */
export async function activatePaidGig(orderId: string, paymentId: string): Promise<ActivationResult> {
  const loadGig = () =>
    supabaseAdmin
      .from("gigs")
      .select("id, status, total_escrow, razorpay_order_id, razorpay_payment_id")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();

  const { data: gig, error } = await loadGig();
  if (error) throw error;
  if (!gig) return { outcome: "not_found" };

  if (gig.status === "pending_payment") {
    const captureError = await ensurePaymentCaptured(gig, paymentId);
    if (captureError) return { outcome: "failed", gigId: gig.id, error: captureError };

    const { data: activated, error: updateErr } = await supabaseAdmin
      .from("gigs")
      .update({
        status: "searching",
        lifecycle_state: "searching",
        razorpay_payment_id: paymentId,
        search_started_at: new Date().toISOString(),
      })
      .eq("id", gig.id)
      .eq("status", "pending_payment")
      .select("id")
      .maybeSingle();
    if (updateErr) throw updateErr;
    if (activated) return { outcome: "activated", gigId: gig.id, status: "searching" };
  }

  // Either another call got here first, or the buyer cancelled while paying.
  const { data: current, error: reloadErr } = await loadGig();
  if (reloadErr || !current) throw reloadErr ?? new Error("Gig disappeared during activation.");

  if (current.status === "cancelled" && !current.razorpay_payment_id) {
    const refund = await refundPayment(paymentId, current.id);
    if (!refund.ok) return { outcome: "failed", gigId: current.id, error: refund.error };
    await supabaseAdmin
      .from("gigs")
      .update({ razorpay_payment_id: paymentId })
      .eq("id", current.id)
      .is("razorpay_payment_id", null);
    return { outcome: "cancelled", gigId: current.id, status: "cancelled" };
  }
  return { outcome: "already_active", gigId: current.id, status: current.status };
}
