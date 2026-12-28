import { GoogleGenAI, Type } from "@google/genai";

export interface WorkerRecord {
  worker_id: string;
  role?: string;
  name?: string;
  email?: string;
  city?: string;
  about?: string;
  details?: string;
  categories: string[] | string;
  skills: string[] | string;
  tier?: string;
  onboarding_score?: number;
  rating_avg?: number;
  standing?: string;
  is_pan_verified?: boolean;
  payout_ready?: boolean;
  capacity: number;
  tasks_completed: number;
  is_online: boolean;
  terms_accepted: boolean;
}

export interface OnboardingAudit {
  totalScore: number;        // 0 - 100
  experienceScore: number;   // 0 - 45
  claimScore: number;        // 0 - 35
  depthScore: number;        // 0 - 20
  inferredYears: number;
  inferredTier: "T1" | "T2" | "T3" | "T4";
  vettingSummary: string;
}

export interface TaskInput {
  title: string;
  description: string;
  category: string;
  requiredSkills: string[];
  budgetInr: number;
  durationHours: number;
  jobTier?: string;
  posterId?: string;
  declinedWorkerIds?: string[];
  minScoreThreshold?: number;
  requirePanVerified?: boolean;
  useGemini?: boolean;
}

export interface RankedSpecialist {
  rank: number;
  worker_id: string;
  name: string;
  city: string;
  tier: string;
  inferredYears: number;
  onboardingScore: number;
  onboardingBreakdown: OnboardingAudit;
  tasks_completed: number;
  exactSkillScore: number;
  smartScore: number;
  briefHits: number;
  matchedSkills: string[];
  missingSkills: string[];
  rationale: string;
  reserveStatus: "ACTIVE_QUEUE" | "HELD_ON_RESERVE";
}

const TIER_WEIGHT: Record<string, number> = {
  standard: 1,
  T1: 1,
  T2: 2,
  T3: 3,
  T4: 4,
  expert: 4,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
};

export function parseArrayField(field: unknown): string[] {
  if (!field) return [];
  if (Array.isArray(field)) return field.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof field === "string") {
    const trimmed = field.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map(String).map((s) => s.trim()).filter(Boolean) : [];
      } catch {
        // Fall through
      }
    }
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      return trimmed
        .slice(1, -1)
        .split(",")
        .map((s) => s.replace(/^"|"$/g, "").trim())
        .filter(Boolean);
    }
    return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export function extractSkillsFromProfile(worker: WorkerRecord): string[] {
  const structured = parseArrayField(worker.skills);
  if (structured.length > 0) return structured;

  const rawText = [worker.details, worker.about].filter(Boolean).join(", ");
  if (!rawText) return [];

  return rawText
    .split(/[,;/\n]+/)
    .map((token) => token.replace(/\.$/, "").trim())
    .filter((token) => token.length >= 2 && token.length <= 50);
}

export function parseExperienceYears(text: string): number {
  if (!text) return 0;
  const t = text.toLowerCase();

  // Check "2 decades" or "two decades"
  const decNum = t.match(/(\d+(?:\.\d+)?)\s*decades?/);
  if (decNum) return parseFloat(decNum[1]) * 10;

  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${word}\\s+decades?\\b`).test(t)) {
      return val * 10;
    }
  }

  // Check numeric years ("15 years", "9.8 yrs", "10+ years")
  const yrMatches = Array.from(t.matchAll(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)/g));
  if (yrMatches.length > 0) {
    return Math.max(...yrMatches.map((m) => parseFloat(m[1])));
  }

  // Check written word years ("five years")
  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${word}\\s+(?:years?|yrs?)\\b`).test(t)) {
      return val;
    }
  }

  // Seniority fallback
  if (/\b(senior|principal|lead|veteran|phd)\b/.test(t)) {
    return 5;
  }

  return 0;
}

export function inferTierFromYears(years: number): "T1" | "T2" | "T3" | "T4" {
  if (years >= 10) return "T4";
  if (years >= 5) return "T3";
  if (years >= 2) return "T2";
  return "T1";
}

/**
 * Onboarding Profile Vetting & Scoring Engine (0 - 100)
 * Uses saved test_score / onboarding_score when > 0, or computes deterministic score from profile & skills.
 */
export function computeOnboardingProfileScore(worker: WorkerRecord): OnboardingAudit {
  const about = (worker.about || "").trim();
  const details = (worker.details || "").trim();
  const combined = `${about} ${details}`.trim();

  // 1. Work Experience & Tenure Depth (0 - 45 pts)
  const years = parseExperienceYears(combined);
  let experienceScore = 5;
  if (years >= 15) experienceScore = 45;
  else if (years >= 10) experienceScore = 40;
  else if (years >= 7) experienceScore = 34;
  else if (years >= 4) experienceScore = 26;
  else if (years >= 2) experienceScore = 18;
  else if (years > 0) experienceScore = 12;

  // 2. Claim-to-Evidence Verification (0 - 35 pts)
  const skillTokens = extractSkillsFromProfile(worker);
  const stopWords = new Set([
    "years",
    "year",
    "experience",
    "with",
    "into",
    "have",
    "working",
    "worked",
    "over",
    "more",
    "than",
    "and",
    "the",
    "for",
  ]);

  const aboutKeywords = Array.from(
    new Set(
      about
        .toLowerCase()
        .split(/[^a-z0-9+#]+/)
        .filter((w) => w.length >= 4 && !stopWords.has(w))
    )
  );

  const detailsLower = details.toLowerCase();
  const overlapHits = aboutKeywords.filter((w) => detailsLower.includes(w)).length;

  let claimScore = 10;
  if (skillTokens.length >= 6) claimScore += 12;
  else if (skillTokens.length >= 3) claimScore += 8;
  else if (skillTokens.length >= 1) claimScore += 4;

  const detailsWordCount = details.split(/\s+/).filter(Boolean).length;
  if (overlapHits >= 2) claimScore += 13;
  else if (overlapHits === 1) claimScore += 8;
  else if (detailsWordCount >= 8 || skillTokens.length >= 10) claimScore += 5;

  claimScore = Math.min(35, claimScore);

  // 3. Profile Depth & Specificity (0 - 20 pts)
  const aboutWordCount = about.split(/\s+/).filter(Boolean).length;
  let depthScore = 0;
  if (aboutWordCount >= 25) depthScore += 10;
  else if (aboutWordCount >= 10) depthScore += 7;
  else if (aboutWordCount >= 4) depthScore += 4;

  if (detailsWordCount >= 20 || skillTokens.length >= 15) depthScore += 10;
  else if (detailsWordCount >= 8 || skillTokens.length >= 5) depthScore += 7;
  else if (detailsWordCount >= 3 || skillTokens.length >= 1) depthScore += 4;

  const totalScore =
    typeof worker.onboarding_score === "number" && worker.onboarding_score > 0
      ? Math.min(100, Math.round(worker.onboarding_score))
      : Math.min(100, experienceScore + claimScore + depthScore);

  const inferredTier =
    worker.tier && ["T1", "T2", "T3", "T4"].includes(worker.tier)
      ? (worker.tier as "T1" | "T2" | "T3" | "T4")
      : inferTierFromYears(years);

  const vettingSummary =
    typeof worker.onboarding_score === "number" && worker.onboarding_score > 0
      ? `Verified onboarding score ${totalScore}/100 (${skillTokens.length} verified skills).`
      : years > 0
        ? `${years} yrs verified tenure (${experienceScore}/45), ${skillTokens.length} skill claims substantiated (${claimScore}/35), profile depth (${depthScore}/20).`
        : `${skillTokens.length} verified skills (${claimScore}/35), profile depth (${depthScore}/20).`;

  return {
    totalScore,
    experienceScore,
    claimScore,
    depthScore,
    inferredYears: years,
    inferredTier,
    vettingSummary,
  };
}

const SYNONYM_MAP: Record<string, string[]> = {
  copywriting: ["copywriting", "copy writing", "ad writing", "sales", "website content", "landing", "copywriter"],
  sales: ["sales", "copywriting", "ad writing", "conversion", "landing", "marketing"],
  conversion: ["conversion", "copywriting", "ad writing", "sales", "marketing", "seo"],
  cpg: ["cpg", "brand", "branding", "marketing", "product description", "consumer", "ad writing"],
  editing: ["editing", "copyediting", "copy editing", "proofreading", "humanised", "humanizing", "editor"],
  human: ["human", "humanised", "humanizing", "proofreading", "editorial", "editing"],
  marketing: ["marketing", "brand", "branding", "seo", "ad writing", "campaigns", "social media"],
  strategy: ["strategy", "strategist", "planning", "editorial", "content plan", "audit", "audits"],
  storytelling: ["storytelling", "narrative", "creative writing", "content strategy", "editorial", "creative"],
  editorial: ["editorial", "editor", "editing", "content strategy", "journalism", "articles", "blogs"],
  social: ["social", "social media", "instagram", "reels", "youtube", "campaigns"],
  saas: ["saas", "full stack", "fullstack", "web application", "backend", "architecture", "microservices"],
  react: ["react", "reactjs", "next", "nextjs", "frontend", "angular", "vue"],
  node: ["node", "nodejs", "express", "nestjs", "backend", "api", "rest"],
  postgresql: ["postgresql", "postgres", "sql", "mysql", "database", "mongodb", "oracle"],
  payroll: ["payroll", "enterprise", "erp", "backend", "microservices", "database", "full stack"],
  inventory: ["inventory", "erp", "ecommerce", "woocommerce", "shopify", "database", "full stack"],
  operations: ["operations", "strategy", "process", "management", "workflow", "systems", "audit"],
  ai: ["ai", "artificial intelligence", "automation", "llm", "machine learning", "prompt engineering", "rag", "agents"],
  systems: ["systems", "architecture", "workflow", "automation", "process", "operations", "backend"],
  scaling: ["scaling", "growth", "strategy", "marketing", "operations", "audit"],
};

function computeBaselineOverlap(
  worker: WorkerRecord,
  requiredSkills: string[]
): {
  score: number;
  matched: string[];
  missing: string[];
} {
  if (requiredSkills.length === 0) {
    return { score: 100, matched: [], missing: [] };
  }

  const profileBlob = [
    ...extractSkillsFromProfile(worker),
    worker.about || "",
    worker.details || "",
  ]
    .join(" ")
    .toLowerCase();

  const matched: string[] = [];
  const missing: string[] = [];

  for (const req of requiredSkills) {
    const reqLower = req.trim().toLowerCase();
    const words = reqLower.split(/[\s/&+-]+/).filter((w) => w.length > 1);

    const isHit =
      profileBlob.includes(reqLower) ||
      words.some((word) => {
        const synonyms = SYNONYM_MAP[word] || [word];
        return synonyms.some((syn) => profileBlob.includes(syn));
      });

    if (isHit) {
      matched.push(req);
    } else {
      missing.push(req);
    }
  }

  return {
    score: Math.round((matched.length / requiredSkills.length) * 100),
    matched,
    missing,
  };
}

async function evaluateBatchFast(
  ai: GoogleGenAI,
  task: TaskInput,
  batch: {
    worker_id: string;
    tier: string;
    onboarding_score: number;
    tasks_completed: number;
    skills: string[];
    about?: string;
    details?: string;
  }[]
): Promise<
  Map<
    string,
    { smartScore: number; matchedSkills: string[]; missingSkills: string[]; rationale: string }
  >
> {
  const batchMap = new Map();

  const systemInstruction = `You are Humynity's Specialist Matching & Technical Assessment Engine.
Evaluate each candidate specialist against the client's task brief and required skill matrix using their verified skills, bio (about), service details, and onboarding credibility score.

SCORING RULES:
- Score from 0 to 100 based on practical ability to deliver the task.
- Recognize semantic equivalencies (e.g., "React.js + Node.js + PostgreSQL" matches "Full Stack SaaS"; "Copywriting + Ad writing + Website content" matches "Sales Page Copywriting").
- Penalize domain mismatches: if a candidate's bio shows they specialize in an unrelated niche (e.g., automotive-only or medical-only) when a specific niche is required, reflect that nuance in the score.
- Keep rationale to 1 crisp sentence explaining the fit or gap.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      evaluations: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            worker_id: { type: Type.STRING },
            smart_score: { type: Type.NUMBER },
            matched_skills: { type: Type.ARRAY, items: { type: Type.STRING } },
            missing_skills: { type: Type.ARRAY, items: { type: Type.STRING } },
            rationale: { type: Type.STRING },
          },
          required: ["worker_id", "smart_score", "matched_skills", "missing_skills", "rationale"],
        },
      },
    },
    required: ["evaluations"],
  };

  const promptPayload = {
    task: {
      title: task.title,
      category: task.category,
      description: task.description,
      required_skills: task.requiredSkills,
    },
    candidates: batch,
  };

  const apiCall = ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: `Score these specialists:\n${JSON.stringify(promptPayload)}`,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema,
      temperature: 0.1,
    },
  });

  const timeoutGuard = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("Gemini batch exceeded 6s live-dispatch budget")), 6000)
  );

  const response: any = await Promise.race([apiCall, timeoutGuard]);
  const parsed = JSON.parse(response.text || "{}");

  if (Array.isArray(parsed.evaluations)) {
    for (const item of parsed.evaluations) {
      batchMap.set(item.worker_id, {
        smartScore: Math.max(0, Math.min(100, Math.round(Number(item.smart_score) || 0))),
        matchedSkills: item.matched_skills || [],
        missingSkills: item.missing_skills || [],
        rationale: item.rationale || "Evaluated via Gemini 3.8-Flash.",
      });
    }
  }

  return batchMap;
}

async function evaluateWithGemini(
  task: TaskInput,
  candidates: {
    worker_id: string;
    tier: string;
    onboarding_score: number;
    tasks_completed: number;
    skills: string[];
    about?: string;
    details?: string;
  }[]
): Promise<
  Map<
    string,
    { smartScore: number; matchedSkills: string[]; missingSkills: string[]; rationale: string }
  >
> {
  const resultsMap = new Map();
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || candidates.length === 0) return resultsMap;

  const ai = new GoogleGenAI({ apiKey });

  const CHUNK_SIZE = 15;
  const chunks: typeof candidates[] = [];
  for (let i = 0; i < candidates.length; i += CHUNK_SIZE) {
    chunks.push(candidates.slice(i, i + CHUNK_SIZE));
  }

  const batchResults = await Promise.allSettled(
    chunks.map((chunk) => evaluateBatchFast(ai, task, chunk))
  );

  let fulfilledCount = 0;
  for (const res of batchResults) {
    if (res.status === "fulfilled") {
      fulfilledCount++;
      for (const [k, v] of res.value.entries()) {
        resultsMap.set(k, v);
      }
    }
  }

  if (fulfilledCount === 0 && chunks.length > 0) {
    throw new Error("Gemini upstream busy (503/timeout); switched to fast local scorer.");
  }

  return resultsMap;
}

export function deduplicateExperts(workers: WorkerRecord[]): WorkerRecord[] {
  const uniqueExpertsMap = new Map<string, WorkerRecord>();
  for (const w of workers) {
    if (w.role && w.role.toLowerCase() !== "expert") continue;
    const dedupeKey = (w.email || w.worker_id).trim().toLowerCase();
    const existing = uniqueExpertsMap.get(dedupeKey);
    if (!existing) {
      uniqueExpertsMap.set(dedupeKey, w);
    } else {
      const existingLen = (existing.details?.length || 0) + (existing.about?.length || 0);
      const currentLen = (w.details?.length || 0) + (w.about?.length || 0);
      if (currentLen > existingLen) {
        uniqueExpertsMap.set(dedupeKey, w);
      }
    }
  }
  return Array.from(uniqueExpertsMap.values());
}

export async function rankSpecialists(
  workers: WorkerRecord[],
  task: TaskInput
): Promise<{
  jobType: "LONG_OR_HIGH_TIER" | "SHORT_RAPID";
  scoringEngineUsed: "GEMINI_3_8_FLASH" | "ONBOARDING_WEIGHTED_FALLBACK";
  totalPoolScanned: number;
  domainEligibleCount: number;
  ranked: RankedSpecialist[];
}> {
  const declinedSet = new Set(task.declinedWorkerIds || []);
  const minThreshold = task.minScoreThreshold ?? 70;

  // 0. Filter out non-experts and deduplicate repeat emails
  const uniqueExperts = deduplicateExperts(workers);

  // 1. Hard Gate: Availability, Standing, Optional KYC Gate & Strict Domain Competence
  const domainEligible = uniqueExperts.filter((w) => {
    if (!w.terms_accepted || !w.is_online || Number(w.capacity) <= 0) return false;
    if (w.standing && ["suspended", "banned"].includes(w.standing.toLowerCase())) return false;
    if (task.requirePanVerified && w.is_pan_verified !== true) return false;
    if (task.posterId && w.worker_id === task.posterId) return false;
    if (declinedSet.has(w.worker_id)) return false;

    const categories = parseArrayField(w.categories).map((c) => c.toLowerCase());
    return categories.includes(task.category.trim().toLowerCase());
  });

  if (domainEligible.length === 0) {
    return {
      jobType: task.durationHours >= 4 || task.budgetInr >= 5000 ? "LONG_OR_HIGH_TIER" : "SHORT_RAPID",
      scoringEngineUsed: "ONBOARDING_WEIGHTED_FALLBACK",
      totalPoolScanned: uniqueExperts.length,
      domainEligibleCount: 0,
      ranked: [],
    };
  }

  // Pre-compute Onboarding Profile Scores (/100) for every eligible candidate
  const onboardingAuditMap = new Map<string, OnboardingAudit>();
  for (const w of domainEligible) {
    onboardingAuditMap.set(w.worker_id, computeOnboardingProfileScore(w));
  }

  // 2. Semantic Assessment via Fast Gemini Gate (with instant fallback)
  let geminiScores = new Map();
  let usedGemini = false;
  if (task.useGemini !== false) {
    try {
      const compactCandidates = domainEligible.map((w) => {
        const audit = onboardingAuditMap.get(w.worker_id)!;
        return {
          worker_id: w.worker_id,
          tier: audit.inferredTier,
          onboarding_score: audit.totalScore,
          tasks_completed: Number(w.tasks_completed) || 0,
          skills: extractSkillsFromProfile(w).slice(0, 40),
          about: w.about || "",
          details: w.details || "",
        };
      });
      geminiScores = await evaluateWithGemini(task, compactCandidates);
      usedGemini = geminiScores.size > 0;
    } catch (err: any) {
      console.warn("[Matching Engine] Fast fallback active:", err?.message || err);
    }
  }

  // Brief specificity tokens for secondary tie-breaking
  const briefTokens = new Set(
    `${task.title} ${task.description}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 3)
  );

  // 3. Score & Threshold Filtering
  const scoredCandidates = domainEligible
    .map((w) => {
      const audit = onboardingAuditMap.get(w.worker_id)!;
      const baseline = computeBaselineOverlap(w, task.requiredSkills);
      const aiEval = geminiScores.get(w.worker_id);

      const workerBlob = `${w.about || ""} ${w.details || ""} ${extractSkillsFromProfile(w).join(" ")}`.toLowerCase();
      let briefHits = 0;
      for (const token of briefTokens) {
        if (workerBlob.includes(token)) briefHits++;
      }

      const smartScore = aiEval ? aiEval.smartScore : baseline.score;
      return {
        worker_id: w.worker_id,
        name: w.name || w.worker_id,
        city: w.city || "India",
        tier: audit.inferredTier,
        inferredYears: audit.inferredYears,
        onboardingScore: audit.totalScore,
        onboardingBreakdown: audit,
        tasks_completed: Number(w.tasks_completed) || 0,
        exactSkillScore: baseline.score,
        smartScore,
        briefHits,
        jitter: Math.random(),
        matchedSkills: aiEval ? aiEval.matchedSkills : baseline.matched,
        missingSkills: aiEval ? aiEval.missingSkills : baseline.missing,
        rationale: aiEval
          ? aiEval.rationale
          : `Skill match ${baseline.score}% • Onboarding credibility ${audit.totalScore}/100.`,
      };
    })
    .filter((c) => c.smartScore >= minThreshold);

  // 4. Short-Job vs. Long-Job Distribution Engine + Onboarding Score Tie-Breaker
  const isLongOrHighTier =
    task.durationHours >= 4 ||
    task.budgetInr >= 5000 ||
    task.jobTier === "T3" ||
    task.jobTier === "T4";

  const hasZeroJobCandidates = scoredCandidates.some((c) => c.tasks_completed === 0);

  const annotated = scoredCandidates.map((c) => {
    const weight = TIER_WEIGHT[c.tier] || 1;
    const isVeteran = weight >= 3 && c.tasks_completed >= 2;
    const reserveStatus: "ACTIVE_QUEUE" | "HELD_ON_RESERVE" =
      !isLongOrHighTier && isVeteran && hasZeroJobCandidates
        ? "HELD_ON_RESERVE"
        : "ACTIVE_QUEUE";

    return { ...c, reserveStatus };
  });

  annotated.sort((a, b) => {
    // 1. Active queue always ahead of held-on-reserve
    if (a.reserveStatus !== b.reserveStatus) {
      return a.reserveStatus === "ACTIVE_QUEUE" ? -1 : 1;
    }

    if (isLongOrHighTier) {
      // Long / High-Tier: Tier Weight -> Task Skill Match -> Onboarding Score (/100) -> Tenure Years -> Completed Tasks
      const tierDiff = (TIER_WEIGHT[b.tier] || 1) - (TIER_WEIGHT[a.tier] || 1);
      if (tierDiff !== 0) return tierDiff;
      if (b.smartScore !== a.smartScore) return b.smartScore - a.smartScore;
      if (b.onboardingScore !== a.onboardingScore) return b.onboardingScore - a.onboardingScore;
      if (b.inferredYears !== a.inferredYears) return b.inferredYears - a.inferredYears;
      return b.tasks_completed - a.tasks_completed;
    } else {
      // Short / Rapid: Task Skill Match -> Fairness (0-job priority) -> Onboarding Score (/100) -> Tenure Years -> Brief Specificity -> Jitter
      if (b.smartScore !== a.smartScore) return b.smartScore - a.smartScore;
      if (a.tasks_completed !== b.tasks_completed) return a.tasks_completed - b.tasks_completed;
      if (b.onboardingScore !== a.onboardingScore) return b.onboardingScore - a.onboardingScore;
      if (b.inferredYears !== a.inferredYears) return b.inferredYears - a.inferredYears;
      if (b.briefHits !== a.briefHits) return b.briefHits - a.briefHits;
      return a.jitter - b.jitter;
    }
  });

  return {
    jobType: isLongOrHighTier ? "LONG_OR_HIGH_TIER" : "SHORT_RAPID",
    scoringEngineUsed: usedGemini ? "GEMINI_3_8_FLASH" : "ONBOARDING_WEIGHTED_FALLBACK",
    totalPoolScanned: uniqueExperts.length,
    domainEligibleCount: domainEligible.length,
    ranked: annotated.map(({ jitter: _jitter, ...item }, idx) => ({
      rank: idx + 1,
      ...item,
    })),
  };
}