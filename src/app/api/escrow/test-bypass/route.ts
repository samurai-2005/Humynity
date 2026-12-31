import { after, NextResponse } from "next/server";
import { errorMessage, getAuthenticatedUser, supabaseAdmin } from "@/lib/server/auth";
import { dispatchInBackground } from "@/lib/server/dispatch";
import { isRazorpayTestMode } from "@/lib/server/razorpay";

export const maxDuration = 60;

/** Test keys only: marks the buyer's own unpaid gig as paid without Razorpay, then starts the search. */
export async function POST(req: Request) {
  if (!isRazorpayTestMode()) {
    return NextResponse.json(
      { error: "Forbidden: The payment bypass only works with Razorpay test keys." },
      { status: 403 }
    );
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const gigId = body?.gigId;
    if (typeof gigId !== "string" || !gigId) {
      return NextResponse.json({ error: "Missing gigId." }, { status: 400 });
    }

    const { data: gig, error: lookupErr } = await supabaseAdmin
      .from("gigs")
      .select("id, poster_id, status")
      .eq("id", gigId)
      .maybeSingle();
    if (lookupErr) throw lookupErr;
    if (!gig) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    if (gig.poster_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Only the task buyer can bypass this payment." },
        { status: 403 }
      );
    }

    // The status filter makes this safe against a double click or a real payment landing at the same time.
    const { data: activated, error: updateErr } = await supabaseAdmin
      .from("gigs")
      .update({
        status: "searching",
        lifecycle_state: "searching",
        razorpay_payment_id: `pay_test_${Date.now()}`,
        search_started_at: new Date().toISOString(),
      })
      .eq("id", gig.id)
      .eq("poster_id", user.id)
      .eq("status", "pending_payment")
      .select("id")
      .maybeSingle();
    if (updateErr) throw updateErr;
    if (!activated) {
      return NextResponse.json({ error: "This task isn't waiting for a payment." }, { status: 409 });
    }

    after(() => dispatchInBackground(gig.id));
    return NextResponse.json({ success: true, gigId: gig.id, status: "searching" });
  } catch (err) {
    console.error("[Escrow Test Bypass Error]:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
