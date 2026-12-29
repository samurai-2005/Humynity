import { after, NextResponse } from "next/server";
import { errorMessage, getAuthenticatedUser, hmacMatches, supabaseAdmin } from "@/lib/server/auth";
import { dispatchInBackground } from "@/lib/server/dispatch";
import { activatePaidGig } from "@/lib/server/escrow";

export const maxDuration = 60;

/** Proves the buyer paid, captures the payment and starts the search. Safe to call again. */
export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    if (
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string"
    ) {
      return NextResponse.json(
        { error: "Missing razorpay_order_id, razorpay_payment_id or razorpay_signature." },
        { status: 400 }
      );
    }

    const isGenuine = hmacMatches(
      `${razorpay_order_id}|${razorpay_payment_id}`,
      razorpay_signature,
      process.env.RAZORPAY_KEY_SECRET
    );
    if (!isGenuine) {
      return NextResponse.json({ error: "The payment signature is invalid." }, { status: 400 });
    }

    const { data: gig, error: lookupErr } = await supabaseAdmin
      .from("gigs")
      .select("poster_id")
      .eq("razorpay_order_id", razorpay_order_id)
      .maybeSingle();
    if (lookupErr) throw lookupErr;
    if (!gig) return NextResponse.json({ error: "Task not found for this order." }, { status: 404 });
    if (gig.poster_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Only the task buyer can verify this payment." },
        { status: 403 }
      );
    }

    const result = await activatePaidGig(razorpay_order_id, razorpay_payment_id);
    switch (result.outcome) {
      case "not_found":
        return NextResponse.json({ error: "Task not found for this order." }, { status: 404 });
      case "failed":
        console.error(`[Escrow Verify] Gig ${result.gigId}:`, result.error);
        return NextResponse.json({ error: result.error, gigId: result.gigId }, { status: 502 });
      case "cancelled":
        return NextResponse.json(
          { error: "This task was cancelled, so your payment is being returned.", gigId: result.gigId },
          { status: 409 }
        );
      case "activated":
        after(() => dispatchInBackground(result.gigId));
    }
    return NextResponse.json({ success: true, gigId: result.gigId, status: result.status });
  } catch (err) {
    console.error("[Escrow Verify Error]:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
