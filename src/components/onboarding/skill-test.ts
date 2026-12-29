/** Out of 100. */
export const PASS_SCORE = 60;
export const TEST_DURATION_SECONDS = 10 * 60;
/** Eight questions give passing scores of 63, 75, 88, and 100, so every tier can be reached. */
export const TEST_QUESTION_COUNT = 8;

export type Tier = "T1" | "T2" | "T3" | "T4";

/** Lowest score out of 100 for each tier, highest tier first. */
export const TIER_BANDS: ReadonlyArray<{ tier: Tier; min: number }> = [
  { tier: "T4", min: 93 },
  { tier: "T3", min: 85 },
  { tier: "T2", min: 75 },
  { tier: "T1", min: PASS_SCORE },
];

/** Null below the pass mark. */
export function getTier(testScore: number): Tier | null {
  return TIER_BANDS.find((band) => testScore >= band.min)?.tier ?? null;
}

/** As sent by /api/worker/skill-test. Correct answers stay on the server. */
export interface SkillTestQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
}

/** Graded by /api/worker/onboard. */
export interface SkillTestResult {
  attemptId: string;
  correctCount: number;
  total: number;
  /** Out of 100. Saved as workers.test_score. */
  testScore: number;
  /** Null when the test wasn't passed. */
  tier: Tier | null;
  autoSubmitted: boolean;
  breakdown: Array<{ id: string; topic: string; prompt: string; correct: boolean; answered: boolean }>;
}
