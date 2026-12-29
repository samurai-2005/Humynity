import {
  DOMAIN_QUESTIONS,
  PRACTICE_QUESTIONS,
  type BankQuestion,
} from "@/components/onboarding/question-bank";

/** Out of 100. */
export const PASS_SCORE = 60;
export const TEST_DURATION_SECONDS = 10 * 60;
const DOMAIN_QUESTION_COUNT = 5;
const PRACTICE_QUESTION_COUNT = 3;
/** Eight questions give passing scores of 63, 75, 88, and 100, so every tier can be reached. */
export const TEST_QUESTION_COUNT = DOMAIN_QUESTION_COUNT + PRACTICE_QUESTION_COUNT;
const MAX_TEST_DOMAINS = 3;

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

export interface SkillTestQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export interface SkillTestResult {
  correctCount: number;
  total: number;
  /** Out of 100. Saved as workers.test_score. */
  testScore: number;
  /** Null when the test wasn't passed. */
  tier: Tier | null;
  autoSubmitted: boolean;
  breakdown: Array<{ id: string; topic: string; prompt: string; correct: boolean; answered: boolean }>;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function toQuestion([prompt, correct, ...wrong]: BankQuestion, topic: string): SkillTestQuestion {
  const options = shuffle([correct, ...wrong]);
  return { id: prompt, topic, prompt, options, correctIndex: options.indexOf(correct) };
}

/** Draws a fresh test: questions from up to three chosen domains, plus some on working with buyers. */
export function buildSkillTest(domains: string[]): SkillTestQuestion[] {
  const pools = domains
    .filter((domain) => DOMAIN_QUESTIONS[domain])
    .slice(0, MAX_TEST_DOMAINS)
    .map((domain) => ({ domain, questions: shuffle(DOMAIN_QUESTIONS[domain]) }));

  const questions: SkillTestQuestion[] = [];
  for (let i = 0; pools.length > 0 && i < DOMAIN_QUESTION_COUNT; i++) {
    const { domain, questions: pool } = pools[i % pools.length];
    const next = pool.pop();
    if (next) questions.push(toQuestion(next, domain));
  }
  for (const question of shuffle(PRACTICE_QUESTIONS).slice(0, PRACTICE_QUESTION_COUNT)) {
    questions.push(toQuestion(question, "Working with buyers"));
  }
  return questions;
}

export function evaluateSkillTest(
  questions: SkillTestQuestion[],
  answers: Record<string, number>,
  autoSubmitted: boolean
): SkillTestResult {
  const breakdown = questions.map(({ id, topic, prompt, correctIndex }) => ({
    id,
    topic,
    prompt,
    correct: answers[id] === correctIndex,
    answered: answers[id] !== undefined,
  }));
  const total = breakdown.length;
  const correctCount = breakdown.filter((item) => item.correct).length;
  const testScore = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  return { correctCount, total, testScore, tier: getTier(testScore), autoSubmitted, breakdown };
}
