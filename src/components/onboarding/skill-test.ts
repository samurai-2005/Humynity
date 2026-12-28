const PASS_PERCENTAGE = 60;

export interface SkillTestQuestion {
  id: string;
  skill: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export interface SkillTestResult {
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  autoSubmitted: boolean;
}

/** Work-practice questions, phrased around the specialist's own domains. */
export function getSkillTestQuestions(domains: string[]): SkillTestQuestion[] {
  const s0 = domains[0];
  const s1 = domains[1] ?? s0;
  const s2 = domains[2] ?? s0;

  return [
    {
      id: "q1",
      skill: s0,
      prompt: `A buyer submits a tight brief in ${s0} with two ambiguous edge cases. What is the strongest first step before starting execution?`,
      options: [
        "Assume the fastest path and send the finished file without checking.",
        "Highlight both edge cases concisely in the workplace chat with your recommended default.",
        "Wait silently until the buyer sends a follow-up message.",
        "Cancel the task immediately because the brief is imperfect.",
      ],
      correctIndex: 1,
    },
    {
      id: "q2",
      skill: s0,
      prompt: `When delivering work inside ${s0}, which handoff package creates the highest buyer confidence?`,
      options: [
        "Only raw unorganized drafts with no summary.",
        "A short summary of changes, key assumptions, and clear next-step verification checks.",
        "Screenshots only with zero explanations.",
        "A link to an unrelated external template.",
      ],
      correctIndex: 1,
    },
    {
      id: "q3",
      skill: s1,
      prompt: `You notice midway through a ${s1} task that a dependency will delay delivery by 2 hours. What should you do?`,
      options: [
        "Flag the blocker early in chat, share partial progress, and propose an updated ETA.",
        "Say nothing and submit late without explanation.",
        "Submit incomplete placeholder work and mark it done.",
        "Ask the buyer to repost the job from scratch.",
      ],
      correctIndex: 0,
    },
    {
      id: "q4",
      skill: s2,
      prompt: `Before finalizing a ${s2} deliverable containing figures or metrics, which check is non-negotiable?`,
      options: [
        "Skip verification to save five minutes.",
        "Cross-check totals, units, and edge inputs against the buyer's source brief.",
        "Round every number arbitrarily so the table looks shorter.",
        "Remove source assumptions so nobody asks questions.",
      ],
      correctIndex: 1,
    },
    {
      id: "q5",
      skill: s0,
      prompt: `After receiving constructive revision feedback on a completed milestone, what reflects Humynity's quality standard?`,
      options: [
        "Acknowledge the exact points, apply targeted fixes promptly, and confirm what changed.",
        "Argue against all feedback before reading it carefully.",
        "Ignore the message until escrow expires.",
        "Deliver an entirely different project scope without approval.",
      ],
      correctIndex: 0,
    },
  ];
}

export function evaluateSkillTest(
  questions: SkillTestQuestion[],
  answers: Record<string, number>,
  autoSubmitted: boolean
): SkillTestResult {
  const total = questions.length;
  const score = questions.filter((q) => answers[q.id] === q.correctIndex).length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  return { score, total, percentage, passed: percentage >= PASS_PERCENTAGE, autoSubmitted };
}
