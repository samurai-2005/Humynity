import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { errorMessage } from "@/lib/server/auth";

export async function POST() {
  try {
    const cookieStore = await cookies();

    // 1. Identify the authenticated user from the session cookie
    const supabaseUser = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {}
          },
        },
      }
    );

    const {
      data: { user },
      error: userErr,
    } = await supabaseUser.auth.getUser();

    if (userErr || !user) {
      return NextResponse.json({ error: "Unauthorized session." }, { status: 401 });
    }

    const userId = user.id;

    // 2. Initialize Supabase Admin with Service Role Key
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: { autoRefreshToken: false, persistSession: false },
      }
    );

    // 3. Refuse while money or work is still in progress, on either side of a task
    const { data: openGigs, error: openErr } = await supabaseAdmin
      .from("gigs")
      .select("status, razorpay_payment_id")
      .or(`poster_id.eq.${userId},worker_id.eq.${userId}`)
      .in("status", ["searching", "unmatched", "locked", "delivered"]);
    if (openErr) throw openErr;

    if (openGigs.some((gig) => gig.status === "locked" || gig.status === "delivered")) {
      return NextResponse.json(
        { error: "You have tasks in progress. Finish or cancel them before you delete your account." },
        { status: 409 }
      );
    }
    // A paid search still holds the buyer's money. Cancelling it is what triggers the refund.
    if (openGigs.some((gig) => gig.razorpay_payment_id)) {
      return NextResponse.json(
        { error: "You have paid tasks that are still open. Cancel them to get your refund first." },
        { status: 409 }
      );
    }

    // 4. Close unpaid tasks, then delete the records linked to the user. Stop at the first failure.
    const { error: cancelErr } = await supabaseAdmin
      .from("gigs")
      .update({ status: "cancelled", lifecycle_state: "cancelled" })
      .eq("poster_id", userId)
      .in("status", ["pending_payment", "searching", "unmatched"])
      .is("razorpay_payment_id", null);
    if (cancelErr) throw cancelErr;
    const { error: workerErr } = await supabaseAdmin.from("workers").delete().eq("worker_id", userId);
    if (workerErr) throw workerErr;
    const { error: profileErr } = await supabaseAdmin.from("profiles").delete().eq("id", userId);
    if (profileErr) throw profileErr;

    // 5. Permanently remove the user from auth.users
    const { error: deleteAuthErr } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (deleteAuthErr) {
      console.error("[Account Deletion Error]:", deleteAuthErr);
      return NextResponse.json(
        { error: deleteAuthErr.message || "Failed to remove auth account." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, message: "Account deleted successfully." });
  } catch (err) {
    console.error("[Account Delete Route Error]:", err);
    return NextResponse.json(
      { error: errorMessage(err, "Server error processing deletion.") },
      { status: 500 }
    );
  }
}
