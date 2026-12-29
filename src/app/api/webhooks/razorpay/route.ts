import { after, NextResponse } from "next/server";
import { hmacMatches, supabaseAdmin } from "@/lib/server/auth";
import { dispatchInBackground } from "@/lib/server/dispatch";
import { activatePaidGig } from "@/lib/server/escrow";

export const maxDuration = 60;

interface WebhookEvent {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string | null; error_description?: string | null } };
    payout?: {
      entity?: {
        id?: string;
        status?: string;
        failure_reason?: string | null;
        status_details?: { description?: string | null } | null;
        notes?: { gig_id?: string } | null;
      };
    };
  };
}

/**
 * Razorpay events. Finishes a checkout whose browser closed, and records what became of payouts.
 * Any non-2xx answer makes Razorpay send the event again, so only temporary problems return one.
 */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[Razorpay Webhook] RAZORPAY_WEBHOOK_SECRET is not configured.");
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 500 });
  }

  // The signature covers the exact bytes, so verify before parsing.
  const rawBody = await req.text();
  if (!hmacMatches(rawBody, req.headers.get("x-razorpay-signature"), secret)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  try {
    const { event, payload }: WebhookEvent = JSON.parse(rawBody);
    const payment = payload?.payment?.entity;

    switch (event) {
      // Orders use manual capture. If the browser closes before /api/escrow/verify runs, the payment is
      // only authorized, and payment.captured / order.paid never fire. payment.authorized covers that.
      case "payment.authorized":
      case "payment.captured":
      case "order.paid": {
        if (!payment?.id || !payment.order_id) break;
        const result = await activatePaidGig(payment.order_id, payment.id);
        if (result.outcome === "activated") {
          after(() => dispatchInBackground(result.gigId));
        } else if (result.outcome === "failed") {
          console.error(`[Razorpay Webhook] ${event} for gig ${result.gigId}:`, result.error);
          return NextResponse.json({ error: result.error }, { status: 502 });
        }
        break;
      }

      // The gig stays in pending_payment: the buyer can retry on the same order.
      case "payment.failed":
        console.warn(
          `[Razorpay Webhook] Payment ${payment?.id} failed for ${payment?.order_id}: ${payment?.error_description}`
        );
        break;

      // A payout can still fail after RazorpayX accepted it.
      case "payout.processed":
      case "payout.failed":
      case "payout.rejected":
      case "payout.reversed": {
        const payout = payload?.payout?.entity;
        const gigId = payout?.notes?.gig_id;
        if (!payout?.id || !gigId) break;
        const status = event.slice("payout.".length);
        const { error } = await supabaseAdmin
          .from("gigs")
          .update({
            payout_id: payout.id,
            payout_status: status,
            payout_error:
              status === "processed"
                ? null
                : payout.status_details?.description || payout.failure_reason || `Payout ${status}.`,
          })
          .eq("id", gigId)
          .or(`payout_id.is.null,payout_id.eq.${payout.id}`);
        if (error) throw error;
        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[Razorpay Webhook Error]:", err);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
