import { NextResponse } from "next/server";
import {
  errorMessage,
  getAuthenticatedUser,
  isInternalRequest,
  supabaseAdmin,
} from "@/lib/server/auth";
import { dispatchGig } from "@/lib/server/dispatch";

export const maxDuration = 60;

/** Moves a search on. Allowed for the gig's buyer, or for a server that sends x-internal-secret. */
export async function POST(req: Request) {
  try {
    const isInternal = isInternalRequest(req);
    const user = isInternal ? null : await getAuthenticatedUser(req);
    if (!isInternal && !user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { gigId } = await req.json();
    if (typeof gigId !== "string" || !gigId) {
      return NextResponse.json({ error: "Missing gigId parameter" }, { status: 400 });
    }

    const { data: gig, error } = await supabaseAdmin
      .from("gigs")
      .select("id, poster_id")
      .eq(gigId.startsWith("order_") ? "razorpay_order_id" : "id", gigId)
      .maybeSingle();
    if (error || !gig) {
      return NextResponse.json({ error: "Gig record not found" }, { status: 404 });
    }
    if (user && gig.poster_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Only the task buyer can dispatch this task." },
        { status: 403 }
      );
    }

    const { httpStatus, body } = await dispatchGig(gig.id);
    return NextResponse.json(body, { status: httpStatus });
  } catch (error) {
    console.error("[Dispatcher Error]:", error);
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 });
  }
}
