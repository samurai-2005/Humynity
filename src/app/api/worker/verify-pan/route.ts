import { NextResponse } from "next/server";
import { errorMessage, getAuthenticatedUser, supabaseAdmin as supabase } from "@/lib/server/auth";
import { isRazorpayTestMode } from "@/lib/server/razorpay";

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const REJECTED_NAME_MATCHES = ["NO_MATCH", "POOR_PARTIAL_MATCH"];

type PanCheck =
  | { ok: true; registeredName: string; provider: "sandbox" | "cashfree" }
  | { ok: false; status: number; error: string };

/** https://api.cashfree.com/verification/pan. Cashfree only accepts requests from allowlisted IPs. */
async function verifyWithCashfree(pan: string, name: string): Promise<PanCheck> {
  const clientId = process.env.CASHFREE_CLIENT_ID;
  const clientSecret = process.env.CASHFREE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    console.error("[PAN Verification] CASHFREE_CLIENT_ID / CASHFREE_CLIENT_SECRET are not configured.");
    return { ok: false, status: 503, error: "PAN verification isn't available yet. Please try again later." };
  }

  try {
    const res = await fetch("https://api.cashfree.com/verification/pan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": clientId,
        "x-client-secret": clientSecret,
      },
      body: JSON.stringify({ pan, name }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[PAN Verification] Cashfree HTTP ${res.status}:`, data?.code, data?.message);
      return res.status === 400 || res.status === 422
        ? { ok: false, status: 422, error: "This PAN couldn't be verified. Check it and try again." }
        : { ok: false, status: 502, error: "PAN verification service temporarily unavailable." };
    }
    // A 200 only means the check ran. `valid` is the answer.
    if (data.valid !== true) {
      return { ok: false, status: 422, error: "This PAN isn't valid. Check it and try again." };
    }
    if (!data.name_match_result || REJECTED_NAME_MATCHES.includes(data.name_match_result)) {
      return {
        ok: false,
        status: 422,
        error: "The name on this PAN doesn't match your account holder name.",
      };
    }
    return { ok: true, registeredName: data.registered_name || "", provider: "cashfree" };
  } catch (err) {
    console.error("[PAN Verification] Cashfree network error:", err);
    return { ok: false, status: 502, error: "PAN verification service temporarily unavailable." };
  }
}

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const body = await req.json();
    const workerId = body.workerId || user.id;
    const normalizedPan = String(body.panNumber || "").trim().toUpperCase();

    if (workerId !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Cannot verify PAN for another specialist account." },
        { status: 403 }
      );
    }

    if (!normalizedPan) {
      return NextResponse.json({ error: "Missing panNumber." }, { status: 400 });
    }

    if (!PAN_REGEX.test(normalizedPan)) {
      return NextResponse.json(
        { error: "Invalid PAN format. Must be 10 characters (e.g. ABCDE1234F)." },
        { status: 400 }
      );
    }

    const { data: existingWorker, error: lookupErr } = await supabase
      .from("workers")
      .select("worker_id, account_holder_name")
      .eq("worker_id", user.id)
      .maybeSingle();

    if (lookupErr || !existingWorker) {
      return NextResponse.json(
        { error: "Specialist profile not found. Complete basic onboarding first." },
        { status: 404 }
      );
    }

    const isTestMode = isRazorpayTestMode();
    let check: PanCheck;
    if (isTestMode) {
      // Sandbox: any correctly formatted PAN passes. Never reachable with live or missing keys.
      check = { ok: true, registeredName: "", provider: "sandbox" };
    } else {
      const { first_name, last_name } = user.user_metadata ?? {};
      const name =
        String(body.accountName || "").trim() ||
        existingWorker.account_holder_name ||
        `${first_name || ""} ${last_name || ""}`.trim();
      if (!name) {
        return NextResponse.json({ error: "Account holder name is required." }, { status: 400 });
      }
      check = await verifyWithCashfree(normalizedPan, name);
    }

    if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

    const { error: dbErr } = await supabase
      .from("workers")
      .update({ pan_number: normalizedPan, is_pan_verified: true })
      .eq("worker_id", user.id);

    if (dbErr) {
      console.error("[PAN Verification] DB Update Error:", dbErr);
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      isVerified: true,
      registeredName: check.registeredName,
      provider: check.provider,
      mode: isTestMode ? "test" : "live",
      message: "PAN verified.",
    });
  } catch (err) {
    console.error("[PAN Verification Exception]:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
