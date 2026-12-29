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

function parseArrayField(field: unknown): string[] {
  if (!field) return [];
  if (Array.isArray(field)) return field.map(String);
  if (typeof field === "string") {
    try {
      const parsed = JSON.parse(field);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { gigId, action } = await req.json();

    if (!gigId || !action) {
      return NextResponse.json(
        { error: "Missing required parameters: gigId or action" },
        { status: 400 }
      );
    }

    const { data: gig, error: fetchErr } = await supabase
      .from("gigs")
      .select("*")
      .eq("id", gigId)
      .maybeSingle();

    if (fetchErr || !gig) {
      return NextResponse.json({ error: "Gig not found" }, { status: 404 });
    }

    if (gig.poster_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: Only the task buyer can perform review or cancellation actions." },
        { status: 403 }
      );
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    const isTestMode = !keyId || keyId.startsWith("rzp_test_");

    switch (action) {
      case "satisfied": {
        if (gig.status === "rated") {
          return NextResponse.json(
            { error: "Task is already approved and escrow has been finalized." },
            { status: 400 }
          );
        }

        if (gig.status !== "delivered") {
          return NextResponse.json(
            { error: "Cannot approve task before deliverables have been submitted." },
            { status: 400 }
          );
        }

        const { error: updateErr } = await supabase
          .from("gigs")
          .update({
            status: "rated",
            lifecycle_state: "completed",
            completed_at: new Date().toISOString(),
          })
          .eq("id", gigId)
          .eq("status", "delivered");

        if (updateErr) throw updateErr;

        let payoutDetails: any = null;

        if (gig.worker_id) {
          const { data: worker } = await supabase
            .from("workers")
            .select(
              "razorpay_fund_account_id, is_pan_verified, account_holder_name, tasks_completed"
            )
            .eq("worker_id", gig.worker_id)
            .single();

          await supabase
            .from("workers")
            .update({
              capacity: 1,
              tasks_completed: (Number(worker?.tasks_completed) || 0) + 1,
            })
            .eq("worker_id", gig.worker_id);

          if (worker?.razorpay_fund_account_id) {
            try {
              const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
              const baseAmount = Number(gig.base_budget) || 0;
              const tdsRate = worker.is_pan_verified ? 0.01 : 0.05;
              const tdsDeduction = Math.round(baseAmount * tdsRate);
              const netPayoutPaise = Math.round((baseAmount - tdsDeduction) * 100);

              if (netPayoutPaise > 0) {
                const payoutPayload = {
                  account_number:
                    process.env.RAZORPAYX_ACCOUNT_NUMBER || "2323230032948293",
                  fund_account_id: worker.razorpay_fund_account_id,
                  amount: netPayoutPaise,
                  currency: "INR",
                  mode: "IMPS",
                  purpose: "payout",
                  queue_if_low_balance: true,
                  reference_id: `GIG_${gigId.slice(0, 8)}`,
                  narration: "Humynity Task Settlement",
                  notes: {
                    gig_id: gigId,
                    worker_id: gig.worker_id,
                    tds_deducted_inr: tdsDeduction,
                  },
                };

                const payoutRes = await fetch("https://api.razorpay.com/v1/payouts", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Basic ${basicAuth}`,
                  },
                  body: JSON.stringify(payoutPayload),
                });

                if (payoutRes.ok) {
                  payoutDetails = await payoutRes.json();
                } else if (isTestMode) {
                  payoutDetails = {
                    id: `pout_test_${Date.now()}`,
                    status: "queued_test",
                    amount: netPayoutPaise,
                    tdsDeductedInr: tdsDeduction,
                  };
                } else {
                  const errorData = await payoutRes.json().catch(() => ({}));
                  console.error("[RazorpayX Live Payout Error]:", errorData);
                }
              }
            } catch (payoutErr) {
              console.error("[RazorpayX Network Error]:", payoutErr);
            }
          } else {
            console.warn(`[Review] Worker ${gig.worker_id} has no linked RazorpayX fund account.`);
          }
        }

        return NextResponse.json({
          success: true,
          message: "Task approved! Escrow settlement initiated to specialist.",
          payout: payoutDetails,
        });
      }

      case "revision": {
        if (gig.status !== "delivered") {
          return NextResponse.json(
            { error: "Revisions can only be requested after work has been delivered." },
            { status: 400 }
          );
        }

        const nextRevisionCount = (gig.revision_count || 0) + 1;

        const { error: updateErr } = await supabase
          .from("gigs")
          .update({
            status: "locked",
            lifecycle_state: "in_progress",
            locked_at: new Date().toISOString(),
            revision_count: nextRevisionCount,
          })
          .eq("id", gigId)
          .eq("status", "delivered");

        if (updateErr) throw updateErr;

        if (gig.worker_id) {
          await supabase
            .from("workers")
            .update({ capacity: 0 })
            .eq("worker_id", gig.worker_id);
        }

        return NextResponse.json({
          success: true,
          message: `Revision #${nextRevisionCount} requested. Specialist countdown restarted at 50% duration.`,
        });
      }

      case "reassign": {
        if (gig.status === "rated" || gig.status === "cancelled") {
          return NextResponse.json(
            { error: "Cannot reassign a finished or cancelled task." },
            { status: 400 }
          );
        }

        const declinedList = parseArrayField(gig.declined_worker_ids);
        if (gig.worker_id) {
          if (!declinedList.includes(gig.worker_id)) {
            declinedList.push(gig.worker_id);
          }
          await supabase
            .from("workers")
            .update({ capacity: 1 })
            .eq("worker_id", gig.worker_id);
        }

        const { error: updateErr } = await supabase
          .from("gigs")
          .update({
            worker_id: null,
            candidate_worker_id: null,
            dispatch_expires_at: null,
            status: "searching",
            lifecycle_state: "searching",
            search_started_at: new Date().toISOString(),
            declined_worker_ids: declinedList,
            preview_file_url: null,
            source_file_url: null,
          })
          .eq("id", gigId);

        if (updateErr) throw updateErr;

        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
        fetch(`${siteUrl}/api/dispatch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gigId: gig.id,
            jobCategory: gig.primary_category,
            jobSkills: gig.required_skills,
            jobTier: Number(gig.base_budget) >= 5000 ? "T4" : "T2",
          }),
        }).catch((err) => console.error("[Reassign Dispatch Error]:", err));

        return NextResponse.json({
          success: true,
          message: "Specialist unassigned. Task returned to active matching pool.",
        });
      }

      case "forfeit": {
        if (gig.status === "rated" || gig.status === "cancelled") {
          return NextResponse.json(
            { error: "Cannot forfeit a task that is already completed or cancelled." },
            { status: 400 }
          );
        }

        if (gig.worker_id) {
          await supabase
            .from("workers")
            .update({ capacity: 1 })
            .eq("worker_id", gig.worker_id);
        }

        const { error: updateErr } = await supabase
          .from("gigs")
          .update({
            status: "cancelled",
            lifecycle_state: "cancelled",
            candidate_worker_id: null,
            dispatch_expires_at: null,
          })
          .eq("id", gigId);

        if (updateErr) throw updateErr;

        if (gig.razorpay_payment_id && keyId && keySecret) {
          try {
            const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

            await fetch(
              `https://api.razorpay.com/v1/payments/${gig.razorpay_payment_id}/refund`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Basic ${basicAuth}`,
                },
                body: JSON.stringify({
                  notes: { reason: "Client forfeited gig escrow hold", gig_id: gigId },
                }),
              }
            );
          } catch (refundErr) {
            console.error("[Refund Trigger Exception]:", refundErr);
          }
        }

        return NextResponse.json({
          success: true,
          message: "Gig cancelled. Escrow refund initiated.",
        });
      }

      default:
        return NextResponse.json(
          { error: "Invalid action. Supported: satisfied, revision, reassign, forfeit" },
          { status: 400 }
        );
    }
  } catch (err: any) {
    console.error("[Workspace Review API Error]:", err);
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}