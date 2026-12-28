import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  rankSpecialists,
  parseArrayField,
  WorkerRecord,
} from "@/lib/matching-engine";

// Supabase Admin client with Service Role to bypass RLS for dispatch operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

async function broadcastToWorker(workerId: string, payload: any): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const channel = supabase.channel(`radar_${workerId}`);

    const timeout = setTimeout(() => {
      supabase.removeChannel(channel);
      resolve(false);
    }, 4000);

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        try {
          await channel.send({
            type: "broadcast",
            event: "new_gig",
            payload,
          });
          setTimeout(() => {
            clearTimeout(timeout);
            supabase.removeChannel(channel);
            resolve(true);
          }, 500);
        } catch (err) {
          console.error(`[Broadcast Error] Specialist ${workerId}:`, err);
          clearTimeout(timeout);
          supabase.removeChannel(channel);
          resolve(false);
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        clearTimeout(timeout);
        supabase.removeChannel(channel);
        resolve(false);
      }
    });
  });
}

export async function POST(req: Request) {
  try {
    const { gigId, jobCategory, jobSkills, jobTier, paymentId } = await req.json();

    if (!gigId) {
      return NextResponse.json({ error: "Missing gigId parameter" }, { status: 400 });
    }

    // 1. Fetch Gig Record
    const isOrderId = typeof gigId === "string" && gigId.startsWith("order_");
    let gigQuery = supabase
      .from("gigs")
      .select(
        "id, poster_id, title, description, time_limit_hours, base_budget, primary_category, required_skills, status, worker_id, created_at, search_started_at, declined_worker_ids, dispatch_round, razorpay_payment_id"
      );

    if (isOrderId) {
      gigQuery = gigQuery.eq("razorpay_order_id", gigId);
    } else {
      gigQuery = gigQuery.eq("id", gigId);
    }

    const { data: gigRecord, error: gigFetchErr } = await gigQuery.maybeSingle();

    if (gigFetchErr || !gigRecord) {
      console.error("[Dispatcher] Gig lookup error:", gigFetchErr);
      return NextResponse.json({ error: "Gig record not found" }, { status: 404 });
    }

    const realGigId = gigRecord.id;
    const category = jobCategory || gigRecord.primary_category || "Code Review";
    const requiredSkills = parseArrayField(jobSkills || gigRecord.required_skills);
    const realBudget = Number(gigRecord.base_budget) || 0;
    const durationHours = Number(gigRecord.time_limit_hours) || 2;
    const posterId = gigRecord.poster_id;

    // Helper: Safely expire gig with fallback if custom columns are missing
    const expireGig = async (reason: string) => {
      console.log(`[Dispatcher] Expiring gig ${realGigId}: ${reason}`);

      const { error: fullUpdateErr } = await supabase
        .from("gigs")
        .update({
          status: "unmatched",
          lifecycle_state: "unmatched",
          candidate_worker_id: null,
          dispatch_expires_at: null,
        })
        .eq("id", realGigId);

      if (fullUpdateErr) {
        console.warn(
          "[Dispatcher] Full expire update failed, executing fallback status update:",
          fullUpdateErr.message
        );
        const { error: fallbackErr } = await supabase
          .from("gigs")
          .update({ status: "unmatched" })
          .eq("id", realGigId);

        if (fallbackErr) {
          console.error(
            "[Dispatcher Fatal Error] Could not update gig status to unmatched:",
            fallbackErr
          );
        }
      }

      return NextResponse.json({
        success: false,
        status: "unmatched",
        message: reason,
        gigId: realGigId,
      });
    };

    // If gig is already claimed or terminal, abort
    if (gigRecord.status !== "searching") {
      return NextResponse.json({
        success: true,
        status: gigRecord.status,
        gigId: realGigId,
      });
    }

    // Persist paymentId if provided
    if (paymentId && !gigRecord.razorpay_payment_id) {
      await supabase
        .from("gigs")
        .update({ razorpay_payment_id: paymentId })
        .eq("id", realGigId);
    }

    // 2. Global Timing Check (5-minute overall limit = 300 seconds)
    const searchStartTime = gigRecord.search_started_at
      ? new Date(gigRecord.search_started_at).getTime()
      : new Date(gigRecord.created_at).getTime();

    const elapsedSeconds = Math.floor((Date.now() - searchStartTime) / 1000);
    const remainingSeconds = 300 - elapsedSeconds;

    if (remainingSeconds < 60) {
      return await expireGig(
        `Global search window limit reached (${elapsedSeconds}s elapsed, only ${remainingSeconds}s remaining. Less than compulsory 60s).`
      );
    }

    // 3. Fetch active, KYC-verified specialists with linked payout accounts (excluding poster)
    const { data: allWorkers, error: workersErr } = await supabase
      .from("workers")
      .select(
        "worker_id, categories, skills, tier, capacity, tasks_completed, is_online, terms_accepted, standing, test_score, rating_avg, is_pan_verified, razorpay_fund_account_id"
      )
      .eq("terms_accepted", true)
      .eq("is_online", true)
      .eq("is_pan_verified", true)
      .not("razorpay_fund_account_id", "is", null)
      .gt("capacity", 0)
      .neq("worker_id", posterId);

    if (workersErr || !allWorkers || allWorkers.length === 0) {
      return await expireGig(
        "Zero KYC-verified specialists with linked payout accounts are currently online."
      );
    }

    const eligibleWorkers = allWorkers.filter(
      (w) =>
        w.is_pan_verified === true &&
        Boolean(w.razorpay_fund_account_id) &&
        w.standing !== "suspended" &&
        w.standing !== "banned"
    );

    if (eligibleWorkers.length === 0) {
      return await expireGig(
        "Zero eligible KYC-verified specialists are currently online."
      );
    }

    // Optional safe enrichment from profiles table
    const profileMap = new Map<string, { full_name?: string; city?: string }>();
    try {
      const workerIds = eligibleWorkers.map((w) => w.worker_id);
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, full_name, city")
        .in("id", workerIds);

      if (Array.isArray(profilesData)) {
        for (const p of profilesData) {
          profileMap.set(p.id, { full_name: p.full_name, city: p.city });
        }
      }
    } catch {
      // Ignore profile enrichment errors
    }

    const normalizedWorkers: WorkerRecord[] = eligibleWorkers.map((w) => {
      const prof = profileMap.get(w.worker_id);
      return {
        worker_id: w.worker_id,
        role: "expert",
        name: prof?.full_name || w.worker_id,
        city: prof?.city || "India",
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
      };
    });

    // 4. Run Smart Matching Engine (Domain Gate + Gemini 3.8-Flash / Fallback + Onboarding Score Tie-Breaker)
    const declinedIds: string[] = parseArrayField(gigRecord.declined_worker_ids);
    const matchResult = await rankSpecialists(normalizedWorkers, {
      title: gigRecord.title || `${category} Task`,
      description: gigRecord.description || "",
      category,
      requiredSkills,
      budgetInr: realBudget,
      durationHours,
      jobTier,
      posterId,
      declinedWorkerIds: declinedIds,
      minScoreThreshold: 70,
      requirePanVerified: true,
      useGemini: true,
    });

    if (matchResult.ranked.length === 0) {
      return await expireGig("No eligible specialists available with 70%+ skill match.");
    }

    const bestCandidate = matchResult.ranked[0];

    // Exactly 60 seconds from right now
    const dispatchExpiry = new Date(Date.now() + 60 * 1000).toISOString();
    const updatedDeclined = [...declinedIds, bestCandidate.worker_id];

    // 5. Persist offer to Supabase with fallback
    const { error: offerErr } = await supabase
      .from("gigs")
      .update({
        status: "searching",
        candidate_worker_id: bestCandidate.worker_id,
        dispatch_expires_at: dispatchExpiry,
        match_score: bestCandidate.smartScore,
        declined_worker_ids: updatedDeclined,
        dispatch_round: (gigRecord.dispatch_round || 0) + 1,
      })
      .eq("id", realGigId);

    if (offerErr) {
      console.warn("[Dispatcher] Offer update fallback:", offerErr.message);
      await supabase
        .from("gigs")
        .update({ status: "searching" })
        .eq("id", realGigId);
    }

    // 6. Alert top-ranked specialist exclusively via Realtime
    console.log(
      `[Dispatcher] Round ${(gigRecord.dispatch_round || 0) + 1} (${matchResult.scoringEngineUsed}): Dispatched to ${bestCandidate.worker_id} [Match: ${bestCandidate.smartScore}%, Onboarding: ${bestCandidate.onboardingScore}/100] (strict 60s timer).`
    );

    await broadcastToWorker(bestCandidate.worker_id, {
      gigId: realGigId,
      title: gigRecord.title || `${category} Task`,
      category,
      budget: realBudget,
      matchScore: bestCandidate.smartScore,
      onboardingScore: bestCandidate.onboardingScore,
      rationale: bestCandidate.rationale,
      expiresAt: dispatchExpiry,
    });

    return NextResponse.json({
      success: true,
      status: "dispatched",
      gigId: realGigId,
      candidateWorkerId: bestCandidate.worker_id,
      matchScore: bestCandidate.smartScore,
      onboardingScore: bestCandidate.onboardingScore,
      tier: bestCandidate.tier,
      scoringEngineUsed: matchResult.scoringEngineUsed,
      jobType: matchResult.jobType,
      qualifiedCount: matchResult.ranked.length,
      remainingSeconds,
    });
  } catch (error: any) {
    console.error("[Dispatcher Error]:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}