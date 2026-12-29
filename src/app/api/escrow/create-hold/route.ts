import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { findWorkArea } from "@/lib/constants/categories";
import { errorMessage, getAuthenticatedUser, supabaseAdmin } from "@/lib/server/auth";

const MIN_BUDGET_INR = 500;
const MAX_HOURS = 168;

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const body = await req.json();
    const {
      title,
      description,
      baseBudget,
      timeLimit,
      category,
      selectedSkills,
      // Triage & Execution Metadata
      executionMode,
      modeRationale,
      clientActionInstruction,
      requiredFiles,
      manifestRaw,
      githubUrl,
    } = body;

    // 1. Strict Server-Side Validation
    const numBudget = Math.floor(Number(baseBudget));
    if (!Number.isFinite(numBudget) || numBudget < MIN_BUDGET_INR) {
      return NextResponse.json(
        { error: `Minimum base budget is ₹${MIN_BUDGET_INR}` },
        { status: 400 }
      );
    }
    const hours = Number(timeLimit) || 2;
    if (hours <= 0 || hours > MAX_HOURS) {
      return NextResponse.json(
        { error: `The time limit must be at most ${MAX_HOURS} hours.` },
        { status: 400 }
      );
    }
    // Dispatch matches categories exactly, so an unknown one could be paid for but never matched.
    const area = findWorkArea(typeof category === "string" ? category : null);
    if (!area) {
      return NextResponse.json({ error: "Choose a valid task category." }, { status: 400 });
    }

    // 2. Compute fee and escrow (30% platform & tax overhead)
    const platformFee = Math.round(numBudget * 0.3);
    const totalEscrow = numBudget + platformFee;

    // 3. Create the order. The payment is captured by /api/escrow/verify or the Razorpay webhook.
    const razorpay = new Razorpay({
      key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!,
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });
    const order = await razorpay.orders.create({
      amount: totalEscrow * 100,
      currency: "INR",
      receipt: `rcpt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      payment_capture: false,
      notes: {
        category: area.label,
        poster_id: user.id,
        execution_mode: executionMode === "live_workspace" ? "live_workspace" : "async_task",
      },
    });

    // 4. Persist the task. It stays out of matching until its payment is verified.
    const { data: gig, error: dbError } = await supabaseAdmin
      .from("gigs")
      .insert({
        poster_id: user.id,
        title: title || "New Gig Task",
        description: description || "",
        primary_category: area.label,
        required_skills: Array.isArray(selectedSkills) ? selectedSkills : [],
        time_limit_hours: hours,
        base_budget: numBudget,
        platform_fee: platformFee,
        total_escrow: totalEscrow,
        razorpay_order_id: order.id,
        status: "pending_payment",
        lifecycle_state: "pending_payment",
        // Extended Triage Fields
        execution_mode: executionMode === "live_workspace" ? "live_workspace" : "async_task",
        mode_rationale: modeRationale || null,
        client_action_instruction: clientActionInstruction || null,
        required_files: Array.isArray(requiredFiles) ? requiredFiles : [],
        manifest_raw: manifestRaw || null,
        github_url: githubUrl || null,
      })
      .select("id")
      .single();

    if (dbError || !gig) {
      console.error("[Escrow Create Hold] Database Insert Error:", dbError);
      return NextResponse.json(
        { error: dbError?.message || "Failed to persist gig record" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      orderId: order.id,
      gigId: gig.id,
      amount: Number(order.amount),
      currency: order.currency,
    });
  } catch (error) {
    console.error("[Escrow Create Hold Error]:", error);
    return NextResponse.json(
      { error: errorMessage(error, "Failed to create escrow hold") },
      { status: 500 }
    );
  }
}
