import { after, NextResponse } from "next/server";
import { errorMessage, getAuthenticatedUser, supabaseAdmin } from "@/lib/server/auth";
import { dispatchInBackground } from "@/lib/server/dispatch";

export const maxDuration = 60;

/** The offered specialist passes, so the next one is asked right away. */
export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { gigId } = await req.json();
    if (typeof gigId !== "string" || !gigId) {
      return NextResponse.json({ error: "Missing gigId parameter" }, { status: 400 });
    }

    // The specialist is already in declined_worker_ids: dispatch adds them when it makes the offer.
    const { data: gig, error } = await supabaseAdmin
      .from("gigs")
      .update({ candidate_worker_id: null, dispatch_expires_at: null })
      .eq("id", gigId)
      .eq("status", "searching")
      .eq("candidate_worker_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!gig) {
      return NextResponse.json({ error: "This offer is no longer yours to pass on." }, { status: 409 });
    }

    after(() => dispatchInBackground(gig.id));
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[Decline API] Exception:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
