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
    const { panNumber, payoutMethod, details } = body;

    if (workerId !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Cannot modify payout details for another specialist." },
        { status: 403 }
      );
    }

    if (!payoutMethod || !["bank", "upi"].includes(payoutMethod) || !details) {
      return NextResponse.json(
        { error: "Invalid or missing payoutMethod ('bank' or 'upi') and details." },
        { status: 400 }
      );
    }

    const accountName = String(details.accountName || "").trim();
    if (!accountName) {
      return NextResponse.json({ error: "Account holder name is required." }, { status: 400 });
    }

    if (payoutMethod === "bank") {
      const rawAcct = String(details.accountNumber || "").replace(/\s+/g, "");
      const rawIfsc = String(details.ifsc || "").trim().toUpperCase();
      if (!/^\d{9,18}$/.test(rawAcct)) {
        return NextResponse.json(
          { error: "Bank account number must be 9 to 18 digits." },
          { status: 400 }
        );
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(rawIfsc)) {
        return NextResponse.json(
          { error: "Invalid IFSC code format (e.g. HDFC0001234)." },
          { status: 400 }
        );
      }
    } else {
      const rawUpi = String(details.upiId || "").trim().toLowerCase();
      if (!/^[a-z0-9.\-_]{2,256}@[a-z]{2,64}$/.test(rawUpi)) {
        return NextResponse.json(
          { error: "Invalid UPI ID format (e.g. name@okicici)." },
          { status: 400 }
        );
      }
    }

    const { data: existingWorker, error: workerLookupErr } = await supabase
      .from("workers")
      .select("worker_id, pan_number, is_pan_verified, razorpay_contact_id")
      .eq("worker_id", user.id)
      .maybeSingle();

    if (workerLookupErr || !existingWorker) {
      return NextResponse.json(
        { error: "Specialist profile not found. Complete onboarding first." },
        { status: 404 }
      );
    }

    let finalPan = existingWorker.pan_number;
    let finalPanVerified = Boolean(existingWorker.is_pan_verified);

    if (panNumber && String(panNumber).trim().length > 0) {
      const normalizedPan = String(panNumber).trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(normalizedPan)) {
        return NextResponse.json(
          { error: "Invalid PAN format. Must be 10 characters (e.g. ABCDE1234F)." },
          { status: 400 }
        );
      }
      if (existingWorker.pan_number === normalizedPan && existingWorker.is_pan_verified) {
        finalPanVerified = true;
      } else {
        finalPan = normalizedPan;
      }
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    const isTestMode = !keyId || keyId.startsWith("rzp_test_");
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    let contactId = existingWorker.razorpay_contact_id || "";
    if (!contactId) {
      try {
        const contactRes = await fetch("https://api.razorpay.com/v1/contacts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${basicAuth}`,
          },
          body: JSON.stringify({
            name: accountName,
            type: "vendor",
            reference_id: user.id,
            notes: { platform: "Humynity", worker_id: user.id },
          }),
        });

        if (contactRes.ok) {
          const contactData = await contactRes.json();
          contactId = contactData.id;
        } else if (isTestMode) {
          contactId = `cont_test_${Date.now()}`;
        } else {
          const errData = await contactRes.json().catch(() => ({}));
          return NextResponse.json(
            { error: errData?.error?.description || "Failed to register RazorpayX contact." },
            { status: 502 }
          );
        }
      } catch (err) {
        if (isTestMode) {
          contactId = `cont_test_${Date.now()}`;
        } else {
          console.error("[RazorpayX Contact Error]:", err);
          return NextResponse.json(
            { error: "RazorpayX contact service unavailable." },
            { status: 502 }
          );
        }
      }
    }

    let fundAccountId = "";
    try {
      const fundAccountPayload =
        payoutMethod === "bank"
          ? {
              contact_id: contactId,
              account_type: "bank_account",
              bank_account: {
                name: accountName,
                ifsc: String(details.ifsc).trim().toUpperCase(),
                account_number: String(details.accountNumber).replace(/\s+/g, ""),
              },
            }
          : {
              contact_id: contactId,
              account_type: "vpa",
              vpa: {
                address: String(details.upiId).trim().toLowerCase(),
              },
            };

      const fundRes = await fetch("https://api.razorpay.com/v1/fund_accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${basicAuth}`,
        },
        body: JSON.stringify(fundAccountPayload),
      });

      if (fundRes.ok) {
        const fundData = await fundRes.json();
        fundAccountId = fundData.id;
      } else if (isTestMode) {
        fundAccountId = `fa_test_${Date.now()}`;
      } else {
        const errData = await fundRes.json().catch(() => ({}));
        return NextResponse.json(
          { error: errData?.error?.description || "Failed to tokenize payout fund account." },
          { status: 502 }
        );
      }
    } catch (err) {
      if (isTestMode) {
        fundAccountId = `fa_test_${Date.now()}`;
      } else {
        console.error("[RazorpayX Fund Account Error]:", err);
        return NextResponse.json(
          { error: "RazorpayX fund account service unavailable." },
          { status: 502 }
        );
      }
    }

    const cleanAcct =
      payoutMethod === "bank" ? String(details.accountNumber).replace(/\s+/g, "") : "";
    const maskedAccount =
      payoutMethod === "bank" && cleanAcct.length >= 4
        ? `••••••••${cleanAcct.slice(-4)}`
        : null;

    const { error: dbErr } = await supabase
      .from("workers")
      .update({
        pan_number: finalPan,
        is_pan_verified: finalPanVerified,
        payout_method: payoutMethod,
        razorpay_contact_id: contactId,
        razorpay_fund_account_id: fundAccountId,
        account_holder_name: accountName,
        masked_account_number: maskedAccount,
        ifsc_code: payoutMethod === "bank" ? String(details.ifsc).trim().toUpperCase() : null,
        upi_id: payoutMethod === "upi" ? String(details.upiId).trim().toLowerCase() : null,
      })
      .eq("worker_id", user.id);

    if (dbErr) {
      console.error("[Payout Setup DB Error]:", dbErr);
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      contactId,
      fundAccountId,
      isPanVerified: finalPanVerified,
      mode: isTestMode ? "test" : "live",
      message: "Payout beneficiary securely saved.",
    });
  } catch (err: any) {
    console.error("[Payout Setup Route Error]:", err);
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}