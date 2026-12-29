import { NextResponse } from "next/server";
import type { SkillTestResult } from "@/components/onboarding/skill-test";
import { findWorkArea } from "@/lib/constants/categories";
import { errorMessage, getAuthenticatedUser, supabaseAdmin } from "@/lib/server/auth";
import { gradeSkillTest, type StoredQuestion } from "@/lib/server/skill-test";

/** Time for the answers to arrive after the countdown reaches zero. */
const SUBMIT_GRACE_MS = 60 * 1000;
const MAX_SKILLS = 150;
const WORKER_COLUMNS =
  "worker_id, categories, skills, terms_accepted, is_pan_verified, account_holder_name";

interface Attempt {
  id: string;
  domains: string[];
  questions: StoredQuestion[];
  result: SkillTestResult | null;
  expires_at: string;
}

const badRequest = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Grades a skill test, saves the specialist profile, or both:
 * - `{ attemptId, answers }` grades the attempt. It can be graded only once.
 * - `{ attemptId, profile }` saves the profile with the score and tier of a passed attempt.
 */
export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return badRequest("Unauthorized: Please sign in.", 401);

    const { attemptId, answers, autoSubmitted, profile } = await req.json();
    if (typeof attemptId !== "string" || !attemptId) return badRequest("Take the skill test first.");

    const loadAttempt = async () => {
      const { data, error } = await supabaseAdmin
        .from("skill_test_attempts")
        .select("id, domains, questions, result, expires_at")
        .eq("id", attemptId)
        .eq("worker_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data as Attempt | null;
    };

    const attempt = await loadAttempt();
    if (!attempt) return badRequest("Skill test not found. Please start a new one.", 404);

    // 1. Grade. A repeated submission returns the stored result, so answers can't be tried out.
    let result = attempt.result;
    if (!result) {
      if (!answers || typeof answers !== "object") return badRequest("Submit your answers first.");
      if (Date.now() > Date.parse(attempt.expires_at) + SUBMIT_GRACE_MS) {
        return badRequest("This test has expired. Please start a new one.", 410);
      }
      const graded = gradeSkillTest(attempt.id, attempt.questions, answers, autoSubmitted === true);
      const { data: saved, error } = await supabaseAdmin
        .from("skill_test_attempts")
        .update({ result: graded, submitted_at: new Date().toISOString() })
        .eq("id", attempt.id)
        .is("submitted_at", null)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      result = saved ? graded : (await loadAttempt())?.result ?? null;
      if (!result) throw new Error("The test result couldn't be saved.");
    }
    if (!profile) return NextResponse.json({ success: true, result });

    // 2. Save the profile
    if (!result.tier) return badRequest("Pass the skill test before you continue.", 403);
    if (profile.termsAccepted !== true) return badRequest("Accept the specialist terms to continue.");

    const categories: string[] = Array.isArray(profile.categories)
      ? Array.from(
          new Set<string>(
            profile.categories.flatMap((value: unknown) => findWorkArea(String(value))?.label ?? [])
          )
        )
      : [];
    // The score only counts for the domains it was earned in.
    const coversTest =
      categories.length === attempt.domains.length &&
      categories.every((category) => attempt.domains.includes(category));
    if (!coversTest) return badRequest("Your domains changed. Please take the skill test again.");

    const skills: string[] = Array.isArray(profile.skills)
      ? Array.from(
          new Set<string>(
            profile.skills
              .filter((skill: unknown): skill is string => typeof skill === "string")
              .map((skill: string) => skill.trim().slice(0, 60))
              .filter(Boolean)
          )
        ).slice(0, MAX_SKILLS)
      : [];
    if (skills.length === 0) return badRequest("Add at least one skill.");

    const values = {
      categories,
      skills,
      test_score: result.testScore,
      tier: result.tier,
      terms_accepted: true,
      terms_accepted_at: new Date().toISOString(),
      is_online: false,
    };

    // An existing row keeps its standing and capacity.
    const updated = await supabaseAdmin
      .from("workers")
      .update(values)
      .eq("worker_id", user.id)
      .select(WORKER_COLUMNS)
      .maybeSingle();
    if (updated.error) throw updated.error;

    let worker = updated.data;
    if (!worker) {
      const inserted = await supabaseAdmin
        .from("workers")
        .insert({ worker_id: user.id, capacity: 1, standing: "good", ...values })
        .select(WORKER_COLUMNS)
        .single();
      if (inserted.error) throw inserted.error;
      worker = inserted.data;
    }

    return NextResponse.json({ success: true, result, worker });
  } catch (err) {
    console.error("[Worker Onboard Error]:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
