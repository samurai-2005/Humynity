import "server-only";
import {
  getTier,
  type SkillTestQuestion,
  type SkillTestResult,
} from "@/components/onboarding/skill-test";
import { DOMAIN_QUESTIONS, PRACTICE_QUESTIONS, type BankQuestion } from "@/lib/server/question-bank";

const DOMAIN_QUESTION_COUNT = 5;
const PRACTICE_QUESTION_COUNT = 3;
const MAX_TEST_DOMAINS = 3;

/** Stored in skill_test_attempts.questions. The browser only ever gets it without `correctIndex`. */
export interface StoredQuestion extends SkillTestQuestion {
  correctIndex: number;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Draws a fresh test: questions from up to three chosen domains, plus some on working with buyers. */
export function buildSkillTest(domains: string[]): StoredQuestion[] {
  const pools = domains
    .filter((domain) => DOMAIN_QUESTIONS[domain])
    .slice(0, MAX_TEST_DOMAINS)
    .map((domain) => ({ domain, questions: shuffle(DOMAIN_QUESTIONS[domain]) }));

  const drawn: Array<{ topic: string; question: BankQuestion }> = [];
  for (let i = 0; pools.length > 0 && i < DOMAIN_QUESTION_COUNT; i++) {
    const { domain, questions } = pools[i % pools.length];
    const next = questions.pop();
    if (next) drawn.push({ topic: domain, question: next });
  }
  for (const question of shuffle(PRACTICE_QUESTIONS).slice(0, PRACTICE_QUESTION_COUNT)) {
    drawn.push({ topic: "Working with buyers", question });
  }

  return drawn.map(({ topic, question: [prompt, correct, ...wrong] }, idx) => {
    const options = shuffle([correct, ...wrong]);
    return { id: `q${idx + 1}`, topic, prompt, options, correctIndex: options.indexOf(correct) };
  });
}

export function gradeSkillTest(
  attemptId: string,
  questions: StoredQuestion[],
  answers: Record<string, unknown>,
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
  return { attemptId, correctCount, total, testScore, tier: getTier(testScore), autoSubmitted, breakdown };
}
