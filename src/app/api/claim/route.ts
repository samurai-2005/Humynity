import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

async function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) return data.user;
    }
  }

  try {
    const cookieStore = await cookies();
    for (const c of cookieStore.getAll()) {
      if (/^sb-.*-auth-token$/.test(c.name) && c.value) {
        const raw = c.value.startsWith("base64-")
          ? Buffer.from(c.value.slice(7), "base64").toString("utf8")
          : c.value;
        const parsed = JSON.parse(raw);
        const token = Array.isArray(parsed) ? parsed[0] : parsed?.access_token;
        if (typeof token === "string" && token) {
          const { data, error } = await supabase.auth.getUser(token);
          if (!error && data?.user) return data.user;
        }
      }
    }
  } catch {
    // Ignore malformed cookies
  }

  return null;
}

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
    let lookupQuery = supabase.from("gigs").select("id, poster_id, status, worker_id");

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

    // 3. ATOMIC LOCK: Update row ONLY if worker_id is still NULL and status is 'searching'
    const { data: lockedGig, error: lockErr } = await supabase
      .from("gigs")
      .update({
        worker_id: user.id,
        candidate_worker_id: null,
        dispatch_expires_at: null,
        status: "locked",
        lifecycle_state: "in_progress",
        locked_at: new Date().toISOString(),
      })
      .eq("id", targetGig.id)
      .is("worker_id", null)
      .eq("status", "searching")
      .select("id, time_limit_hours")
      .maybeSingle();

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
          message: "This task was claimed by another specialist in the dispatch queue.",
        },
        { status: 409 }
      );
    }

    // 4. Enforce Hard Capacity Gate: decrement worker capacity to 0
    await supabase
      .from("workers")
      .update({ capacity: 0 })
      .eq("worker_id", user.id);

    console.log(`[Claim API] Task ${lockedGig.id} atomically locked to specialist ${user.id}`);

    return NextResponse.json({
      success: true,
      message: "Gig successfully locked and capacity allocated.",
      gigId: lockedGig.id,
    });
  } catch (err: any) {
    console.error("[Claim API] Exception:", err);
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}