import { after, NextResponse } from "next/server";
import { parseArrayField } from "@/lib/matching-engine";
import { errorMessage, getAuthenticatedUser, supabaseAdmin as supabase } from "@/lib/server/auth";
import { syncWorkerCapacity } from "@/lib/server/capacity";
import { dispatchInBackground } from "@/lib/server/dispatch";
import { settlePayout, type PayoutOutcome } from "@/lib/server/payout";
import { ensurePaymentCaptured, refundPayment } from "@/lib/server/razorpay";

export const maxDuration = 60;

const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });
const TASK_CHANGED = "This task has just changed. Refresh the page and try again.";

function approvalResponse(payout: PayoutOutcome) {
  const isFailed = payout.payout_status === "failed";
  return NextResponse.json({
    success: true,
    message: isFailed
      ? "Task approved, but the payout to the specialist failed. It has been recorded for follow-up."
      : "Task approved! Escrow settlement initiated to specialist.",
    // The provider's error is stored in gigs.payout_error.
    payout: { id: payout.payout_id, status: payout.payout_status },
  });
}

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { gigId, action } = await req.json();

    if (!gigId || !action) {
      return NextResponse.json(
        { error: "Missing required parameters: gigId or action" },
        { status: 400 }
      );
    }

    const { data: gig, error: fetchErr } = await supabase
      .from("gigs")
      .select("*")
      .eq("id", gigId)
      .maybeSingle();

    if (fetchErr || !gig) {
      return NextResponse.json({ error: "Gig not found" }, { status: 404 });
    }

    if (gig.poster_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Only the task buyer can perform review or cancellation actions." },
        { status: 403 }
      );
    }

    switch (action) {
      case "satisfied": {
        if (gig.status === "rated") {
          // Retry a payout that RazorpayX never accepted. The idempotency key prevents paying twice.
          if (gig.payout_status !== "failed" || gig.payout_id) {
            return NextResponse.json(
              { error: "Task is already approved and escrow has been finalized." },
              { status: 400 }
            );
          }
          const { data: retry, error: retryErr } = await supabase
            .from("gigs")
            .update({ payout_status: "pending", payout_error: null })
            .eq("id", gigId)
            .eq("status", "rated")
            .eq("payout_status", "failed")
            .is("payout_id", null)
            .select("id");
          if (retryErr) throw retryErr;
          if (retry.length === 0) return conflict(TASK_CHANGED);
          return approvalResponse(await settlePayout(gig));
        }

        if (gig.status !== "delivered" || !gig.worker_id) {
          return NextResponse.json(
            { error: "Cannot approve task before deliverables have been submitted." },
            { status: 400 }
          );
        }

        // Never pay a specialist out of money that wasn't collected.
        const paymentError = gig.razorpay_payment_id
          ? await ensurePaymentCaptured(gig, gig.razorpay_payment_id)
          : "No payment is linked to this task.";
        if (paymentError) {
          console.error(`[Review] Gig ${gigId} has no captured payment:`, paymentError);
          return NextResponse.json(
            { error: `We couldn't confirm your payment for this task. ${paymentError}` },
            { status: 402 }
          );
        }

        // Only the request that moves the gig out of 'delivered' may pay out.
        const { data: approved, error: updateErr } = await supabase
          .from("gigs")
          .update({
            status: "rated",
            lifecycle_state: "completed",
            completed_at: new Date().toISOString(),
            payout_status: "pending",
            payout_error: null,
          })
          .eq("id", gigId)
          .eq("status", "delivered")
          .select("id");

        if (updateErr) throw updateErr;
        if (approved.length === 0) return conflict(TASK_CHANGED);

        // Bookkeeping problems must not stop the payout.
        const { data: worker, error: workerErr } = await supabase
          .from("workers")
          .select("tasks_completed")
          .eq("worker_id", gig.worker_id)
          .maybeSingle();
        if (worker) {
          const { error: countErr } = await supabase
            .from("workers")
            .update({ tasks_completed: (Number(worker.tasks_completed) || 0) + 1 })
            .eq("worker_id", gig.worker_id);
          if (countErr) console.error("[Review] tasks_completed not updated:", countErr);
        } else {
          console.error("[Review] Specialist lookup failed:", workerErr);
        }
        await syncWorkerCapacity(gig.worker_id);

        return approvalResponse(await settlePayout(gig));
      }

      case "revision": {
        if (gig.status !== "delivered") {
          return NextResponse.json(
            { error: "Revisions can only be requested after work has been delivered." },
            { status: 400 }
          );
        }

        const nextRevisionCount = (gig.revision_count || 0) + 1;

        const { data: revised, error: updateErr } = await supabase
          .from("gigs")
          .update({
            status: "locked",
            lifecycle_state: "in_progress",
            locked_at: new Date().toISOString(),
            revision_count: nextRevisionCount,
          })
          .eq("id", gigId)
          .eq("status", "delivered")
          .select("id");

        if (updateErr) throw updateErr;
        if (revised.length === 0) return conflict(TASK_CHANGED);

        // The gig is locked again, so this sets capacity to 0.
        await syncWorkerCapacity(gig.worker_id);

        return NextResponse.json({
          success: true,
          message: `Revision #${nextRevisionCount} requested. Specialist countdown restarted at 50% duration.`,
        });
      }

      case "reassign": {
        if (!["searching", "unmatched", "locked", "delivered"].includes(gig.status)) {
          return NextResponse.json(
            { error: "Only a paid, open task can be reassigned." },
            { status: 400 }
          );
        }
        if (!gig.razorpay_payment_id) {
          return NextResponse.json({ error: "This task hasn't been paid for yet." }, { status: 402 });
        }

        const declinedList = parseArrayField(gig.declined_worker_ids);
        if (gig.worker_id && !declinedList.includes(gig.worker_id)) {
          declinedList.push(gig.worker_id);
        }

        const { data: reopened, error: updateErr } = await supabase
          .from("gigs")
          .update({
            worker_id: null,
            candidate_worker_id: null,
            dispatch_expires_at: null,
            status: "searching",
            lifecycle_state: "searching",
            search_started_at: new Date().toISOString(),
            declined_worker_ids: declinedList,
            preview_file_url: null,
            source_file_url: null,
            // The next specialist starts fresh, with the full time limit.
            revision_count: 0,
            locked_at: null,
            delivered_at: null,
          })
          .eq("id", gigId)
          .eq("status", gig.status)
          .select("id");

        if (updateErr) throw updateErr;
        if (reopened.length === 0) return conflict(TASK_CHANGED);

        await syncWorkerCapacity(gig.worker_id);
        after(() => dispatchInBackground(gig.id));

        return NextResponse.json({
          success: true,
          message: "Specialist unassigned. Task returned to active matching pool.",
        });
      }

      case "forfeit": {
        if (gig.status === "rated" || gig.status === "cancelled") {
          return NextResponse.json(
            { error: "Cannot forfeit a task that is already completed or cancelled." },
            { status: 400 }
          );
        }

        // Cancel first: from here on the task can't be approved and paid out while the refund runs.
        const { data: cancelled, error: updateErr } = await supabase
          .from("gigs")
          .update({
            status: "cancelled",
            lifecycle_state: "cancelled",
            candidate_worker_id: null,
            dispatch_expires_at: null,
          })
          .eq("id", gigId)
          .eq("status", gig.status)
          .select("id");

        if (updateErr) throw updateErr;
        if (cancelled.length === 0) return conflict(TASK_CHANGED);

        let refund = null;
        if (gig.razorpay_payment_id) {
          refund = await refundPayment(gig.razorpay_payment_id, gigId);
          if (!refund.ok) {
            console.error(`[Refund Error] Gig ${gigId}:`, refund.error);
            // Reopen the task, so the buyer can try again instead of losing the money silently.
            const { error: revertErr } = await supabase
              .from("gigs")
              .update({ status: gig.status, lifecycle_state: gig.lifecycle_state })
              .eq("id", gigId)
              .eq("status", "cancelled");
            if (revertErr) {
              console.error(`[Refund Error] Gig ${gigId} is cancelled WITHOUT a refund:`, revertErr);
            }
            return NextResponse.json(
              { error: `The refund failed, so the task wasn't cancelled. ${refund.error}` },
              { status: 502 }
            );
          }
        }

        await syncWorkerCapacity(gig.worker_id);

        return NextResponse.json({
          success: true,
          message: !refund
            ? "Gig cancelled. Nothing had been charged."
            : refund.status === "refunded"
            ? "Gig cancelled. Escrow refund initiated."
            : "Gig cancelled. The uncaptured payment will be released by Razorpay.",
          refundId: refund?.refundId ?? null,
        });
      }

      default:
        return NextResponse.json(
          { error: "Invalid action. Supported: satisfied, revision, reassign, forfeit" },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error("[Workspace Review API Error]:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
