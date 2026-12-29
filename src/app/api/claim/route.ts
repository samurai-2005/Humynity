import { NextResponse } from "next/server";
import { errorMessage, getAuthenticatedUser, supabaseAdmin as supabase } from "@/lib/server/auth";
import { syncWorkerCapacity } from "@/lib/server/capacity";

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized: Please sign in." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { gigId } = body;
    const workerId = body.workerId || user.id;

    if (!gigId) {
      return NextResponse.json(
        { success: false, message: "Missing required parameter: gigId" },
        { status: 400 }
      );
    }

    if (workerId !== user.id) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Cannot claim tasks on behalf of another specialist." },
        { status: 403 }
      );
    }

    // 1. Verify claiming specialist exists, completed onboarding + KYC + payout setup, and has capacity
    const { data: worker, error: workerErr } = await supabase
      .from("workers")
      .select(
        "worker_id, terms_accepted, capacity, is_online, is_pan_verified, razorpay_fund_account_id, standing"
      )
      .eq("worker_id", user.id)
      .maybeSingle();

    if (workerErr || !worker) {
      return NextResponse.json(
        { success: false, message: "Specialist record not found." },
        { status: 404 }
      );
    }

    if (!worker.terms_accepted) {
      return NextResponse.json(
        { success: false, message: "Complete specialist onboarding before accepting gigs." },
        { status: 403 }
      );
    }

    if (worker.standing === "suspended" || worker.standing === "banned") {
      return NextResponse.json(
        { success: false, message: "Specialist account is currently restricted." },
        { status: 403 }
      );
    }

    if (!worker.is_pan_verified || !worker.razorpay_fund_account_id) {
      return NextResponse.json(
        {
          success: false,
          message: "Complete PAN KYC verification and payout setup before claiming tasks.",
        },
        { status: 403 }
      );
    }

    if (!worker.is_online) {
      return NextResponse.json(
        { success: false, message: "Switch Radar Online before claiming tasks." },
        { status: 403 }
      );
    }

    if ((worker.capacity ?? 0) <= 0) {
      return NextResponse.json(
        { success: false, message: "Specialist capacity is full (0 slots available)." },
        { status: 429 }
      );
    }

    // 2. Identify target gig by UUID or Razorpay Order ID and prevent self-claiming
    const isOrderId = typeof gigId === "string" && gigId.startsWith("order_");
    let lookupQuery = supabase.from("gigs").select("id, poster_id, razorpay_payment_id, candidate_worker_id, dispatch_expires_at");

    if (isOrderId) {
      lookupQuery = lookupQuery.eq("razorpay_order_id", gigId);
    } else {
      lookupQuery = lookupQuery.eq("id", gigId);
    }

    const { data: targetGig, error: fetchErr } = await lookupQuery.maybeSingle();

    if (fetchErr || !targetGig) {
      return NextResponse.json(
        { success: false, message: "Gig not found." },
        { status: 404 }
      );
    }

    if (targetGig.poster_id === user.id) {
      return NextResponse.json(
        { success: false, message: "You cannot claim a task that you posted." },
        { status: 403 }
      );
    }

    if (!targetGig.razorpay_payment_id) {
      return NextResponse.json(
        { success: false, message: "This task hasn't been paid for yet." },
        { status: 409 }
      );
    }

    if (targetGig.candidate_worker_id !== user.id) {
      return NextResponse.json(
        { success: false, message: "This task isn't offered to you." },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    if (!targetGig.dispatch_expires_at || Date.parse(targetGig.dispatch_expires_at) <= Date.parse(now)) {
      return NextResponse.json(
        { success: false, message: "Your 60-second offer for this task has expired." },
        { status: 410 }
      );
    }

    // 3. Take the specialist's only slot first, so two claims at once can't both succeed
    const { data: slot, error: slotErr } = await supabase
      .from("workers")
      .update({ capacity: 0 })
      .eq("worker_id", user.id)
      .gt("capacity", 0)
      .select("worker_id")
      .maybeSingle();
    if (slotErr) throw slotErr;
    if (!slot) {
      return NextResponse.json(
        { success: false, message: "Specialist capacity is full (0 slots available)." },
        { status: 429 }
      );
    }

    // 4. ATOMIC LOCK: repeats every condition, because the offer may have changed since it was read
    const { data: lockedGig, error: lockErr } = await supabase
      .from("gigs")
      .update({
        worker_id: user.id,
        candidate_worker_id: null,
        dispatch_expires_at: null,
        status: "locked",
        lifecycle_state: "in_progress",
        locked_at: now,
      })
      .eq("id", targetGig.id)
      .is("worker_id", null)
      .eq("status", "searching")
      .eq("candidate_worker_id", user.id)
      .gt("dispatch_expires_at", now)
      .not("razorpay_payment_id", "is", null)
      .select("id")
      .maybeSingle();

    if (lockErr || !lockedGig) await syncWorkerCapacity(user.id);

    if (lockErr) {
      console.error("[Claim API] Lock Error:", lockErr);
      return NextResponse.json(
        { success: false, message: lockErr.message },
        { status: 500 }
      );
    }

    if (!lockedGig) {
      return NextResponse.json(
        {
          success: false,
          message: "This offer has ended or the task is no longer available.",
        },
        { status: 409 }
      );
    }

    console.log(`[Claim API] Task ${lockedGig.id} atomically locked to specialist ${user.id}`);

    return NextResponse.json({
      success: true,
      message: "Gig successfully locked and capacity allocated.",
      gigId: lockedGig.id,
    });
  } catch (err) {
    console.error("[Claim API] Exception:", err);
    return NextResponse.json({ success: false, message: errorMessage(err) }, { status: 500 });
  }
}
