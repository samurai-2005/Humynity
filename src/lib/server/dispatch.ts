import "server-only";
import { parseArrayField, rankSpecialists, type WorkerRecord } from "@/lib/matching-engine";
import { errorMessage, supabaseAdmin } from "@/lib/server/auth";

const SEARCH_WINDOW_SECONDS = 300;
const OFFER_SECONDS = 60;

export interface DispatchResult {
  httpStatus: number;
  body: Record<string, unknown>;
}

async function broadcastToWorker(workerId: string, payload: Record<string, unknown>): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const channel = supabaseAdmin.channel(`radar_${workerId}`);
    const finish = (delivered: boolean) => {
      clearTimeout(timeout);
      supabaseAdmin.removeChannel(channel);
      resolve(delivered);
    };
    const timeout = setTimeout(() => finish(false), 4000);

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        try {
          await channel.send({ type: "broadcast", event: "new_gig", payload });
          setTimeout(() => finish(true), 500);
        } catch (err) {
          console.error(`[Broadcast Error] Specialist ${workerId}:`, err);
          finish(false);
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        finish(false);
      }
    });
  });
}

/**
 * Offers a paid, searching gig to the best specialist who hasn't seen it yet.
 * Call it directly from other routes, after they have authorized the request.
 */
export async function dispatchGig(gigId: string): Promise<DispatchResult> {
  const { data: gig, error: gigErr } = await supabaseAdmin
    .from("gigs")
    .select(
      "id, poster_id, title, description, time_limit_hours, base_budget, primary_category, required_skills, status, created_at, search_started_at, declined_worker_ids, dispatch_round, razorpay_payment_id, candidate_worker_id, dispatch_expires_at"
    )
    .eq("id", gigId)
    .maybeSingle();

  if (gigErr || !gig) {
    console.error("[Dispatcher] Gig lookup error:", gigErr);
    return { httpStatus: 404, body: { error: "Gig record not found" } };
  }
  if (gig.status !== "searching") {
    return { httpStatus: 200, body: { success: true, status: gig.status, gigId } };
  }
  if (!gig.razorpay_payment_id) {
    return { httpStatus: 402, body: { error: "This task hasn't been paid for yet." } };
  }
  // An offer is exclusive for its full 60 seconds.
  if (gig.candidate_worker_id && gig.dispatch_expires_at && Date.parse(gig.dispatch_expires_at) > Date.now()) {
    return { httpStatus: 200, body: { success: true, status: "dispatched", gigId } };
  }

  /**
   * Ranking takes seconds. The write only lands if the gig is still searching in the same round, so it
   * can't undo a claim, a cancellation or an offer made by another dispatch in the meantime.
   */
  const updateIfUnchanged = async (values: Record<string, unknown>): Promise<boolean> => {
    const update = supabaseAdmin
      .from("gigs")
      .update(values)
      .eq("id", gigId)
      .eq("status", "searching")
      .is("worker_id", null);
    const { data, error } = await (gig.dispatch_round === null
      ? update.is("dispatch_round", null)
      : update.eq("dispatch_round", gig.dispatch_round)
    )
      .select("id")
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  };

  const superseded: DispatchResult = {
    httpStatus: 200,
    body: { success: true, status: "superseded", gigId },
  };

  const expireGig = async (reason: string): Promise<DispatchResult> => {
    console.log(`[Dispatcher] Expiring gig ${gigId}: ${reason}`);
    const expired = await updateIfUnchanged({
      status: "unmatched",
      lifecycle_state: "unmatched",
      candidate_worker_id: null,
      dispatch_expires_at: null,
    });
    return expired
      ? { httpStatus: 200, body: { success: false, status: "unmatched", message: reason, gigId } }
      : superseded;
  };

  // 1. Global search window. Each offer needs its full 60 seconds.
  const searchStart = Date.parse(gig.search_started_at ?? gig.created_at);
  const elapsedSeconds = Math.floor((Date.now() - searchStart) / 1000);
  const remainingSeconds = SEARCH_WINDOW_SECONDS - elapsedSeconds;
  if (remainingSeconds < OFFER_SECONDS) {
    return expireGig(`Search window reached (${elapsedSeconds}s elapsed).`);
  }

  // 2. Online specialists with verified KYC, a payout account and a free slot
  const { data: workers, error: workersErr } = await supabaseAdmin
    .from("workers")
    .select(
      "worker_id, categories, skills, tier, capacity, tasks_completed, is_online, terms_accepted, standing, test_score, rating_avg, is_pan_verified"
    )
    .eq("terms_accepted", true)
    .eq("is_online", true)
    .eq("is_pan_verified", true)
    .not("razorpay_fund_account_id", "is", null)
    .gt("capacity", 0)
    .neq("worker_id", gig.poster_id);
  // A database error is not "nobody is online": keep the gig searching so it can be retried.
  if (workersErr) throw workersErr;
  if (workers.length === 0) return expireGig("No KYC-verified specialists are online.");

  const candidates: WorkerRecord[] = workers.map((w) => ({
    worker_id: w.worker_id,
    role: "expert",
    name: w.worker_id,
    categories: w.categories,
    skills: w.skills,
    tier: w.tier || "standard",
    onboarding_score: Number(w.test_score) || 0,
    rating_avg: Number(w.rating_avg) || 5.0,
    standing: w.standing || "good",
    is_pan_verified: Boolean(w.is_pan_verified),
    capacity: Number(w.capacity) || 0,
    tasks_completed: Number(w.tasks_completed) || 0,
    is_online: Boolean(w.is_online),
    terms_accepted: Boolean(w.terms_accepted),
  }));

  // 3. Rank. Category, skills and tier always come from the stored gig, never from the request.
  const category = gig.primary_category || "Code Review";
  const budgetInr = Number(gig.base_budget) || 0;
  const declinedIds = parseArrayField(gig.declined_worker_ids);
  const match = await rankSpecialists(candidates, {
    title: gig.title || `${category} Task`,
    description: gig.description || "",
    category,
    requiredSkills: parseArrayField(gig.required_skills),
    budgetInr,
    durationHours: Number(gig.time_limit_hours) || 2,
    jobTier: budgetInr >= 5000 ? "T4" : "T2",
    posterId: gig.poster_id,
    declinedWorkerIds: declinedIds,
    minScoreThreshold: 70,
    requirePanVerified: true,
    useGemini: true,
  });
  const best = match.ranked[0];
  if (!best) return expireGig("No eligible specialists available with 70%+ skill match.");

  // 4. Save the exclusive offer, then alert the specialist
  const dispatchExpiry = new Date(Date.now() + OFFER_SECONDS * 1000).toISOString();
  const round = (gig.dispatch_round ?? 0) + 1;
  const offered = await updateIfUnchanged({
    candidate_worker_id: best.worker_id,
    dispatch_expires_at: dispatchExpiry,
    match_score: best.smartScore,
    declined_worker_ids: [...declinedIds, best.worker_id],
    dispatch_round: round,
  });
  if (!offered) return superseded;

  console.log(
    `[Dispatcher] Round ${round} (${match.scoringEngineUsed}): ${gigId} offered to ${best.worker_id} [${best.smartScore}%]`
  );
  await broadcastToWorker(best.worker_id, {
    gigId,
    title: gig.title || `${category} Task`,
    category,
    budget: budgetInr,
    matchScore: best.smartScore,
    onboardingScore: best.onboardingScore,
    rationale: best.rationale,
    expiresAt: dispatchExpiry,
  });

  return {
    httpStatus: 200,
    body: {
      success: true,
      status: "dispatched",
      gigId,
      matchScore: best.smartScore,
      scoringEngineUsed: match.scoringEngineUsed,
      jobType: match.jobType,
      qualifiedCount: match.ranked.length,
      remainingSeconds,
    },
  };
}

/** For `after()` callbacks: the buyer's radar page retries, so a failure is only logged. */
export async function dispatchInBackground(gigId: string): Promise<void> {
  try {
    await dispatchGig(gigId);
  } catch (err) {
    console.error(`[Dispatcher] Background dispatch failed for ${gigId}:`, errorMessage(err));
  }
}
