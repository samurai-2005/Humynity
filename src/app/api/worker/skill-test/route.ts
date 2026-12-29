import { NextResponse } from "next/server";
import { TEST_DURATION_SECONDS } from "@/components/onboarding/skill-test";
import { findWorkArea } from "@/lib/constants/categories";
import { errorMessage, getAuthenticatedUser, supabaseAdmin } from "@/lib/server/auth";
import { buildSkillTest } from "@/lib/server/skill-test";

/** Starts a skill test. The answers are stored server-side and graded by /api/worker/onboard. */
export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { domains: requested } = await req.json();
    const domains = Array.isArray(requested)
      ? Array.from(new Set(requested.flatMap((value) => findWorkArea(String(value))?.label ?? [])))
      : [];
    if (domains.length === 0) {
      return NextResponse.json({ error: "Choose at least one domain first." }, { status: 400 });
    }

    const questions = buildSkillTest(domains);
    const { data: attempt, error } = await supabaseAdmin
      .from("skill_test_attempts")
      .insert({
        worker_id: user.id,
        domains,
        questions,
        expires_at: new Date(Date.now() + TEST_DURATION_SECONDS * 1000).toISOString(),
      })
      .select("id")
      .single();
    if (error) throw error;

    return NextResponse.json({
      success: true,
      attemptId: attempt.id,
      durationSeconds: TEST_DURATION_SECONDS,
      questions: questions.map(({ id, topic, prompt, options }) => ({ id, topic, prompt, options })),
    });
  } catch (err) {
    console.error("[Skill Test Start Error]:", err);
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
