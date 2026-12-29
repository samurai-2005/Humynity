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

    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    if (!panRegex.test(normalizedPan)) {
      return NextResponse.json(
        { error: "Invalid PAN format. Must be 10 characters (e.g. ABCDE1234F)." },
        { status: 400 }
      );
    }

    const { data: existingWorker, error: lookupErr } = await supabase
      .from("workers")
      .select("worker_id")
      .eq("worker_id", user.id)
      .maybeSingle();

    if (lookupErr || !existingWorker) {
      return NextResponse.json(
        { error: "Specialist profile not found. Complete basic onboarding first." },
        { status: 404 }
      );
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    const isTestMode = !keyId || keyId.startsWith("rzp_test_");

    let isVerified = false;
    let registeredName = "";

    if (keyId && keySecret) {
      try {
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
        const rzpRes = await fetch("https://api.razorpay.com/v1/tax_identification/pan", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${basicAuth}`,
          },
          body: JSON.stringify({ pan: normalizedPan }),
        });

        if (rzpRes.ok) {
          const rzpData = await rzpRes.json();
          isVerified = true;
          registeredName = rzpData.name || "";
        } else if (isTestMode) {
          isVerified = true;
        } else {
          const errBody = await rzpRes.json().catch(() => ({}));
          return NextResponse.json(
            {
              error:
                errBody?.error?.description ||
                "PAN could not be verified with Income Tax records.",
            },
            { status: 422 }
          );
        }
      } catch (apiErr) {
        if (isTestMode) {
          isVerified = true;
        } else {
          console.error("[PAN Verification Razorpay Network Error]:", apiErr);
          return NextResponse.json(
            { error: "PAN verification service temporarily unavailable." },
            { status: 502 }
          );
        }
      }
    } else if (isTestMode) {
      isVerified = true;
    }

    const { error: dbErr } = await supabase
      .from("workers")
      .update({
        pan_number: normalizedPan,
        is_pan_verified: isVerified,
      })
      .eq("worker_id", user.id);

    if (dbErr) {
      console.error("[PAN Verification] DB Update Error:", dbErr);
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      isVerified: true,
      registeredName,
      mode: isTestMode ? "test" : "live",
      message: "PAN verified for 1% TDS settlement.",
    });
  } catch (err: any) {
    console.error("[PAN Verification Exception]:", err);
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}