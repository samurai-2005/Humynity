"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { useAuth } from "@/components/auth/AuthProvider";
import { StepCvUpload } from "@/components/onboarding/StepCvUpload";
import { StepExtracting } from "@/components/onboarding/StepExtracting";
import {
  StepKycVerification,
  type PayoutKycValues,
} from "@/components/onboarding/StepKycVerification";
import { StepSkillTest, type TestPhase } from "@/components/onboarding/StepSkillTest";
import { readResumeText, suggestFromResume } from "@/components/onboarding/resume";
import {
  getSkillTestQuestions,
  type SkillTestQuestion,
  type SkillTestResult,
} from "@/components/onboarding/skill-test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { createClient } from "@/lib/supabase/client";

// The 11 Master Categories and their complete skill dictionaries
const CATEGORY_MAP: Record<string, string[]> = {
  "Code Review": [
    "Android Development", "Angular", "Api Development", "Aspnet Mvc", "Blazor", "C", "Clojure", "Cobol", "Code Review", "Codeigniter", "CPP", "Csharp", "Dart", "Debugging", "Design Patterns", "Django", "Dotnet", "Dotnet Core", "Elixir", "Expressjs", "Fastapi", "Flask", "Flutter", "Fortran", "Gatsby", "GIT", "GO", "Graphql", "Groovy", "Grpc", "Haskell", "Integration Testing", "Ionic", "Ios Development", "Java", "Javascript", "Jetpack Compose", "Kotlin", "Laravel", "LUA", "Matlab", "Nestjs", "Nextjs", "Nodejs", "Nuxtjs", "Objective C", "OOP", "Performance Tuning Code", "Perl", "PHP", "Python", "R", "Rails", "React", "React Native", "Refactoring", "Regular Expressions", "Remix", "Rest Api", "Ruby", "Rust", "Scala", "Solidity", "Spring Boot", "Svelte", "Swift", "Swiftui", "Symfony", "TDD", "Typescript", "Unit Testing", "Vbnet", "Vuejs", "Webhooks", "Websockets", "Xamarin"
  ],
  "Content & Copy": [
    "Arabic Translation", "Article Rewriting", "Article Writing", "Blog Writing", "Case Study Writing", "Content Audit", "Content Strategy", "Content Writing", "Copy Editing", "Copywriting", "Cover Letter", "Creative Writing", "Editing", "Email Copy", "Fact Checking", "French Translation", "German Translation", "Ghostwriting", "Grant Writing", "Hindi Translation", "Japanese Translation", "Localization", "Mandarin Translation", "Newsletters", "Portuguese Translation", "Press Releases", "Product Descriptions", "Proofreading", "Report Writing", "Resume Writing", "Script Writing", "Seo Writing", "Social Media Copy", "Spanish Translation", "Speech Writing", "Subtitles Captions", "Technical Writing", "Transcription", "Translation", "Ux Writing", "White Paper"
  ],
  "Legal": [
    "Clause Risk Analysis", "Commercial Agreements", "Compliance Legal Review", "Contract Drafting", "Contract Review", "Copyright", "Corporate Law", "Employment Law", "Gdpr Legal", "Ip Law", "Legal Memo", "Legal Research", "Nda Review", "Patents", "Privacy Law", "Saas Agreements", "Term Sheet Review", "Terms Of Service Drafting", "Trademark"
  ],
  "Finance": [
    "Accounting", "Accounts Payable", "Accounts Receivable", "Audit", "Bank Reconciliation", "Bookkeeping", "Budgeting", "Cap Table Analysis", "Cash Flow Modeling", "Equity Research", "Financial Analysis", "Financial Modeling", "Forecasting", "Fp And A", "Internal Controls", "Invoicing", "Tax Preparation", "Tax Research", "Unit Economics", "Valuation"
  ],
  "Data & Analytics": [
    "Ab Testing", "Anomaly Detection", "Bigquery", "Computer Vision", "Dashboard Design", "Data Annotation", "Data Cleansing", "Data Modeling", "Data Pipeline", "Data Visualization", "Data Warehousing", "Databricks", "DBT", "Deep Learning", "ETL", "Experiment Design", "Feature Engineering", "Google Data Studio", "Llm Integration", "Looker", "Machine Learning", "Model Evaluation", "NLP", "Numpy", "Pandas", "Power Bi", "Prompt Engineering", "Pyspark", "Pytorch", "RAG", "Recommendation Systems", "Redshift", "Regression Analysis", "Scikit Learn", "Snowflake", "Spark", "SQL", "Statistical Analysis", "Statistics", "Tableau", "Tensorflow", "Time Series Forecasting", "Vector Databases", "Web Scraping", "Xgboost"
  ],
  "Strategy & Research": [
    "Business Analysis", "Business Plan", "Business Requirements", "Competitor Analysis", "Due Diligence", "Financial Research", "Gtm Strategy", "Industry Analysis", "Investment Research", "Market Research", "Market Sizing", "Okr Design", "Pitch Deck Content", "Qualitative Research", "Strategic Planning", "Survey Research", "Swot Analysis"
  ],
  "Design": [
    "2D Animation", "Adobe Xd", "After Effects", "Canva", "Design Systems", "Figma", "Graphic Design", "Icon Design", "Illustration", "Illustrator", "Indesign", "Infographics", "Interaction Design", "Landing Page Design", "Logo Design", "Mobile App Design", "Motion Graphics", "Photo Retouching", "Photoshop", "Premiere Pro", "Presentation Design", "Prototyping", "Sketch", "Ui Design", "Ux Design", "Video Editing", "Web Design", "Wireframing"
  ],
  "Marketing": [
    "Ad Copy", "Affiliate Marketing", "Campaign Planning", "Content Marketing", "Conversion Rate Optimization", "Email Marketing", "Funnel Design", "Google Ads", "Google Analytics", "Growth Hacking", "Influencer Marketing", "Keyword Research", "Klaviyo", "Lead Generation", "Linkedin Ads", "Mailchimp", "Marketing Automation", "Marketing Strategy", "Meta Ads", "PPC", "SEM", "SEO", "Seo Audit", "Social Media Marketing", "Tiktok Ads"
  ],
  "Tech / Architecture": [
    "Amazon S3", "Ansible", "Apache", "Api Architecture", "Argocd", "AWS", "Aws Lambda", "Azure", "Bash Scripting", "Caching Strategy", "Cassandra", "Celery", "Ci Cd", "Cloud Security", "Cloudflare", "Cloudformation", "Datadog", "Digitalocean", "Distributed Systems", "DNS", "Docker", "Dynamodb", "Elasticsearch", "Event Driven Architecture", "Firebase", "GCP", "Github Actions", "Gitlab Ci", "Grafana", "Helm", "Heroku", "Infra Monitoring", "Jenkins", "Kafka", "Kubernetes", "Linux", "Load Balancing", "Mariadb", "Microservices", "Mongodb", "Mqtt", "Mysql", "Networking", "Nginx", "Oauth", "Observability", "Postgresql", "Powershell", "Prometheus", "Rabbitmq", "Redis", "Reverse Proxy", "Scalability Design", "Site Reliability", "Snowflake Admin", "Sqlite", "Sso Saml", "Supabase", "System Design", "Terraform", "Ubuntu", "Vercel", "VPN"
  ],
  "Branding": [
    "Brand Audit", "Brand Guidelines", "Brand Identity", "Brand Messaging", "Brand Positioning", "Brand Strategy", "Naming", "Rebranding", "Tagline Slogan", "Tone Of Voice", "Visual Identity"
  ],
  "Excel / Spreadsheets": [
    "Conditional Formatting", "Csv Transformation", "Data Entry", "Data Extraction", "Data Processing", "Excel", "Excel Formulas", "Excel Macros", "Excel Vba", "Google Sheets", "Lookup Functions", "Pivot Tables", "Power Query", "Report Automation Sheets", "Spreadsheet Automation", "Spreadsheet Cleanup", "Spreadsheet Modeling"
  ]
};

// Automatic Tier Calculation (T1 - T3)
// Tiers 4 & 5 are strictly reserved for manual elevation based on verified performance
function calculateTier(domainsCount: number, skillsCount: number): "T1" | "T2" | "T3" {
  if (domainsCount >= 2 && skillsCount >= 8) {
    return "T3";
  } else if (skillsCount >= 4 || (domainsCount >= 1 && skillsCount >= 3)) {
    return "T2";
  }
  return "T1";
}

type OnboardingStep = "resume" | "extracting" | "skills" | "test" | "kyc";

const PROGRESS_STEPS: Array<{ label: string; steps: OnboardingStep[] }> = [
  { label: "Resume", steps: ["resume"] },
  { label: "Skills", steps: ["extracting", "skills"] },
  { label: "Skill Test", steps: ["test"] },
  { label: "Payout KYC", steps: ["kyc"] },
];

async function postJson(supabase: SupabaseClient, url: string, body: unknown): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: await getAuthHeaders(supabase),
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || "We couldn't save your payout details. Please try again.");
  }
}

export default function WorkerOnboarding() {
  const router = useRouter();
  const supabase = createClient();
  const { user: authUser } = useAuth();

  const [step, setStep] = useState<OnboardingStep>("resume");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [resumeNotice, setResumeNotice] = useState<string | null>(null);
  const [questions, setQuestions] = useState<SkillTestQuestion[]>([]);
  const [testPhase, setTestPhase] = useState<TestPhase>("intro");
  const [testResult, setTestResult] = useState<SkillTestResult | null>(null);

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [skillSearchQuery, setSkillSearchQuery] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Modals & Flow States
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [activated, setActivated] = useState<"with-kyc" | "without-kyc" | null>(null);
  const [assignedTier, setAssignedTier] = useState<"T1" | "T2" | "T3">("T1");

  const [pageChecking, setPageChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Check if user is already onboarded
  useEffect(() => {
    async function checkExistingWorkerStatus() {
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();

      if (authErr || !user) {
        router.replace("/login");
        return;
      }

      const { data: worker } = await supabase
        .from("workers")
        .select("terms_accepted")
        .eq("worker_id", user.id)
        .maybeSingle();

      if (worker?.terms_accepted) {
        router.replace("/worker/dashboard");
        return;
      }

      setPageChecking(false);
    }

    checkExistingWorkerStatus();
  }, [router, supabase]);

  // Recalculate automatic tier whenever domains or skills change
  useEffect(() => {
    const tier = calculateTier(selectedCategories.length, selectedSkills.length);
    setAssignedTier(tier);
  }, [selectedCategories.length, selectedSkills.length]);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) => {
      if (prev.includes(cat)) {
        const skillsToRemove = CATEGORY_MAP[cat] || [];
        setSelectedSkills((prevSkills) =>
          prevSkills.filter((s) => !skillsToRemove.includes(s))
        );
        return prev.filter((c) => c !== cat);
      } else {
        return [...prev, cat];
      }
    });
  };

  const toggleSkill = (skill: string) => {
    if (selectedSkills.includes(skill)) {
      setSelectedSkills(selectedSkills.filter((s) => s !== skill));
    } else {
      setSelectedSkills([...selectedSkills, skill]);
    }
  };

  const currentSkills = Array.from(
    new Set(selectedCategories.flatMap((cat) => CATEGORY_MAP[cat] || []))
  ).sort();

  const filteredSkills = currentSkills.filter((skill) =>
    skill.toLowerCase().includes(skillSearchQuery.toLowerCase())
  );

  const handleReadResume = async () => {
    if (!resumeFile) return;
    setReadProgress(0);
    setStep("extracting");
    try {
      const text = await readResumeText(resumeFile, setReadProgress);
      const suggestion = suggestFromResume(text, CATEGORY_MAP);
      if (suggestion.skills.length > 0) {
        setSelectedCategories(suggestion.categories);
        setSelectedSkills(suggestion.skills);
        setResumeNotice(
          `We found ${suggestion.skills.length} matching skills in your resume. Remove any that don't apply and add what's missing.`
        );
      } else {
        setResumeNotice("We couldn't find matching skills in this PDF. Please choose them below.");
      }
    } catch (err) {
      console.error("[Onboarding] Resume read error:", err);
      setResumeNotice("We couldn't read this PDF. Please choose your skills below.");
    }
    setStep("skills");
  };

  const handleSkillsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCategories.length === 0 || selectedSkills.length === 0 || !termsAccepted) {
      setError("Please select your primary domains, at least one skill, and agree to the Specialist Agreement.");
      return;
    }
    setError(null);
    setQuestions(getSkillTestQuestions(selectedCategories));
    setTestResult(null);
    setTestPhase("intro");
    setStep("test");
  };

  const handleTestComplete = useCallback((result: SkillTestResult) => {
    setTestResult(result);
    setTestPhase("completed");
  }, []);

  /** Upserts the worker row. The payout APIs only update an existing row, so this must run first. */
  const saveWorkerProfile = async (): Promise<string> => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error("Authentication session expired. Please sign in again.");
    }

    const { error: updateError } = await supabase.from("workers").upsert({
      worker_id: user.id,
      categories: selectedCategories,
      skills: selectedSkills,
      capacity: 1,
      is_online: false, // Stays off until PAN and payout setup both succeed.
      standing: "good",
      tier: calculateTier(selectedCategories.length, selectedSkills.length),
      terms_accepted: true,
      terms_accepted_at: new Date().toISOString(),
    });

    if (updateError) {
      throw new Error(updateError.message || "Failed to finalize specialist onboarding.");
    }
    return user.id;
  };

  const handleKycSubmit = async ({ panNumber, payoutMethod, details }: PayoutKycValues) => {
    const workerId = await saveWorkerProfile();
    await postJson(supabase, "/api/worker/verify-pan", { workerId, panNumber });
    // payout-setup overwrites the stored PAN, so it must always receive panNumber too.
    await postJson(supabase, "/api/worker/payout-setup", { workerId, panNumber, payoutMethod, details });

    const { error: onlineError } = await supabase
      .from("workers")
      .update({ is_online: true })
      .eq("worker_id", workerId);
    // KYC is already saved, so don't ask for it again: the dashboard toggle can still turn radar on.
    if (onlineError) console.error("[Onboarding] Go online error:", onlineError);

    setActivated("with-kyc");
  };

  const handleKycSkip = async () => {
    await saveWorkerProfile();
    setActivated("without-kyc");
  };

  if (pageChecking) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6 text-[var(--text-primary)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[var(--border-hairline)] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-medium">
            Verifying Specialist Status...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      <ol className="flex flex-wrap items-center gap-2 text-xs">
        {PROGRESS_STEPS.map(({ label, steps }, idx) => {
          const isCurrent = steps.includes(step);
          const isDone = idx < PROGRESS_STEPS.findIndex((item) => item.steps.includes(step));
          return (
            <li key={label} className="flex items-center gap-2" aria-current={isCurrent ? "step" : undefined}>
              <span
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-pill border-[1.5px] font-bold ${
                  isCurrent
                    ? "bg-[#0A0A0A] border-[#0A0A0A] text-white"
                    : isDone
                    ? "bg-[#FFF200] border-[#0A0A0A] text-[#0A0A0A]"
                    : "bg-white border-[#0A0A0A]/25 text-[#0A0A0A]/55"
                }`}
              >
                <span className="font-mono">{idx + 1}.</span>
                <span>{label}</span>
              </span>
              {idx < PROGRESS_STEPS.length - 1 && (
                <span aria-hidden="true" className="text-[#0A0A0A]/30 font-bold">→</span>
              )}
            </li>
          );
        })}
      </ol>

      {step === "resume" && (
        <StepCvUpload
          selectedFile={resumeFile}
          onFileChange={setResumeFile}
          onContinue={handleReadResume}
          onSkip={() => {
            setResumeNotice(null);
            setStep("skills");
          }}
        />
      )}

      {step === "extracting" && resumeFile && (
        <StepExtracting fileName={resumeFile.name} progress={readProgress} />
      )}

      {step === "test" && (
        <StepSkillTest
          skills={selectedSkills}
          questions={questions}
          phase={testPhase}
          result={testResult}
          onPhaseChange={setTestPhase}
          onComplete={handleTestComplete}
          onContinueToKyc={() => setStep("kyc")}
          onBack={() => setStep("skills")}
        />
      )}

      {step === "kyc" && (
        <StepKycVerification
          defaultName={authUser?.fullName ?? ""}
          onSubmit={handleKycSubmit}
          onSkip={handleKycSkip}
          onBack={() => setStep("test")}
        />
      )}

      {step === "skills" && (
        <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-8">
          {/* HEADER */}
          <div className="space-y-1.5">
            <span className="inline-flex px-2.5 py-0.5 rounded-pill bg-[#00AEEF]/20 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wider">
              Step 2 of 4
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold">Establish Your Expertise</h1>
            <p className="text-[var(--text-secondary)] text-xs sm:text-sm">
              Tasks are dispatched in real time based on skill precision. Select your domains and competencies below.
            </p>
          </div>

          {resumeNotice && (
            <p role="status" className="p-3.5 rounded-[13px] border border-[#0A0A0A]/25 bg-[#00AEEF]/10 text-xs font-medium">
              {resumeNotice}
            </p>
          )}

          {/* AUTOMATIC TIER STATUS PILL */}
          <div className="p-4 bg-[var(--bg-canvas)] rounded-input border border-[var(--border-hairline)] flex items-center justify-between text-xs">
            <div>
              <span className="font-semibold block text-[var(--text-primary)]">
                Assigned Level:{" "}
                <span className="text-[var(--brand-blue)] font-bold">
                  {assignedTier === "T3"
                    ? "Tier 3 (Multi-Domain Senior)"
                    : assignedTier === "T2"
                    ? "Tier 2 (Core Specialist)"
                    : "Tier 1 (Foundational Specialist)"}
                </span>
              </span>
              <span className="text-[var(--text-secondary)] text-[11px]">
                Automatic placement (T1–T3). Tiers 4 & 5 are awarded via portfolio review & verified delivery record.
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[var(--brand-blue)]/15 text-[var(--text-primary)] border border-[var(--brand-blue)] font-mono font-bold rounded-pill text-xs">
              {assignedTier}
            </span>
          </div>

          <form onSubmit={handleSkillsSubmit} className="space-y-8">

            {/* DOMAIN SELECTION */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  1. Select Primary Domains ({selectedCategories.length} selected)
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.keys(CATEGORY_MAP).map((cat) => {
                  const isSelected = selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`hover-chip items-center h-9 px-4 rounded-pill text-xs font-semibold transition-colors border flex-shrink-0 ${
                        isSelected
                          ? "bg-[var(--text-primary)] text-[var(--bg-canvas)] border-transparent shadow-sm"
                          : "border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {cat} {isSelected ? "✓" : "+"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SKILLS SELECTION */}
            {selectedCategories.length > 0 && (
              <div className="space-y-4 pt-4 border-t border-[var(--border-hairline)]">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    2. Select Your Skills ({selectedSkills.length} selected)
                  </label>
                  {selectedSkills.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSkills([])}
                      className="text-xs text-[var(--brand-pink)] hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  placeholder="Search skills within selected domains..."
                  value={skillSearchQuery}
                  onChange={(e) => setSkillSearchQuery(e.target.value)}
                  className="w-full h-10 px-4 rounded-input border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs focus:outline-none focus:border-[var(--brand-blue)]"
                />

                <div className="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto pr-2 pb-2">
                  {filteredSkills.length > 0 ? (
                    filteredSkills.map((skill) => {
                      const isSelected = selectedSkills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={`hover-chip items-center h-8 px-3 rounded-pill text-xs font-medium transition-colors border flex-shrink-0 ${
                            isSelected
                              ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border-[var(--border-hairline)] shadow-sm"
                              : "border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          {skill} {isSelected ? "✓" : "+"}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)] italic p-2">
                      No matching skills found.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* KYC NOTICE CALLOUT */}
            <div className="p-4 bg-[var(--brand-yellow)]/25 border border-[var(--border-hairline)] rounded-input space-y-1.5 text-xs text-[var(--text-primary)]">
              <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                <svg className="w-4 h-4 flex-shrink-0 text-[var(--text-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>Mandatory Payout KYC Notice</span>
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Once onboarded, you must complete your <strong>Payout KYC (Bank/UPI & PAN)</strong> to accept tasks. Work cannot be dispatched or paid out to unverified accounts.
              </p>
            </div>

            {/* TERMS & CONDITIONS (COMPULSORY CHECKBOX & MODAL TRIGGER) */}
            <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2">
              <div className="flex items-start gap-3">
                <input
                  id="terms-checkbox"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  required
                  className="w-5 h-5 mt-0.5 rounded border border-[var(--border-hairline)] text-[var(--brand-blue)] accent-[var(--brand-blue)] focus:ring-0 cursor-pointer flex-shrink-0"
                />
                <label htmlFor="terms-checkbox" className="text-xs text-[var(--text-secondary)] leading-relaxed cursor-pointer select-none">
                  I agree to the{" "}
                  <button
                    type="button"
                    onClick={() => setShowTermsModal(true)}
                    className="font-bold text-[var(--text-primary)] underline hover:text-[var(--brand-blue)] transition-colors"
                  >
                    <HumynityWordmark showDot={false} /> Specialist Terms & Escrow Service Agreement
                  </button>
                  , acknowledge that task claims are subject to verified KYC, and confirm that my declared expertise is accurate.
                </label>
              </div>
            </div>

            {error && (
              <div className="text-xs text-[var(--brand-pink)] bg-[var(--brand-pink)]/10 p-3 rounded-input">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep("resume")}
                className="h-11 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={selectedCategories.length === 0 || selectedSkills.length === 0 || !termsAccepted}
                className="btn-tactile h-11 px-7 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[var(--brand-blue)] text-[#0A0A0A] font-bold text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Continue to Skill Test →
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 1: TERMS & CONDITIONS MODAL */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--text-primary)]/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-xl max-h-[80vh] flex flex-col bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-panel shadow-2xl p-6">
            <div className="flex justify-between items-center border-b border-[var(--border-hairline)] pb-4">
              <h2 className="text-lg font-bold">Specialist Service Agreement</h2>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto space-y-4 py-4 text-xs text-[var(--text-secondary)] leading-relaxed pr-2">
              <div>
                <h3 className="font-bold text-[var(--text-primary)] mb-1">
                  1. Independent Specialist Representation
                </h3>
                <p>
                  You represent that all skills and domains selected reflect verified professional capability. Inaccurate representations or abandonment of claimed tasks will result in immediate demotion or account termination.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[var(--text-primary)] mb-1">
                  2. Protected Escrow Settlement & Watermarking
                </h3>
                <p>
                  Tasks operate under protected escrow authorization. Deliveries must include watermarked or preview formats during review phases. Funds are disbursed to your linked account once the client approves delivery.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[var(--text-primary)] mb-1">
                  3. Anonymity & Professional Conduct
                </h3>
                <p>
                  Direct exchange of personal contact information (phone numbers, private email, social profiles) is strictly prohibited. All communication and deliveries must remain within the secure task workspace.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[var(--text-primary)] mb-1">
                  4. Compulsory KYC & Tax Compliance
                </h3>
                <p>
                  Disbursements are processed directly via verified Bank Account or UPI upon submission of a valid Permanent Account Number (PAN). Taxes and platform processing fees are deducted at source per regulatory requirements.
                </p>
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setTermsAccepted(true);
                  setShowTermsModal(false);
                }}
                className="h-10 px-6 rounded-pill bg-[var(--brand-blue)] text-[#0A0A0A] font-semibold text-xs hover:opacity-90 transition-colors"
              >
                I Understand & Agree
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: PROFILE ACTIVATED */}
      {activated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--text-primary)]/70 backdrop-blur-sm animate-in fade-in">
          <div data-celebrate="true" className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-panel p-6 shadow-2xl text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-[var(--brand-yellow)] border border-[var(--border-hairline)] text-[var(--text-primary)] flex items-center justify-center mx-auto">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>

            <div>
              <span className="px-3 py-1 bg-[var(--brand-blue)]/15 text-[var(--text-primary)] border border-[var(--brand-blue)] rounded-pill text-xs font-bold uppercase tracking-wider">
                Profile Active: {assignedTier}
              </span>
              <h2 className="text-xl font-bold mt-2">
                {activated === "with-kyc" ? "You're All Set" : "Final Step: Complete Payout KYC"}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                {activated === "with-kyc"
                  ? "Your PAN and payout account are linked. Task invitations arrive on your Live Radar while it is online."
                  : "Your expertise has been recorded. Your radar stays offline until you link your Bank/UPI and PAN details. After that, you can turn it on from your dashboard."}
              </p>
            </div>

            {activated === "with-kyc" ? (
              <button
                type="button"
                onClick={() => router.push("/worker/dashboard")}
                className="w-full h-11 bg-[var(--brand-blue)] hover:opacity-90 text-[#0A0A0A] font-semibold text-xs rounded-pill transition-colors shadow-md"
              >
                Go to Live Radar →
              </button>
            ) : (
              <>
                <div className="p-3 bg-[var(--brand-yellow)]/25 border border-[var(--border-hairline)] rounded-input text-[11px] text-[var(--text-primary)] text-left">
                  <strong>Why is this compulsory?</strong> Escrow payments cannot be routed or settled to specialist accounts without a verified payout destination.
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => router.push("/worker/settings/payouts")}
                    className="w-full h-11 bg-[var(--brand-blue)] hover:opacity-90 text-[#0A0A0A] font-semibold text-xs rounded-pill transition-colors shadow-md"
                  >
                    Complete Payout KYC Now →
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/worker/dashboard")}
                    className="w-full h-10 border border-[var(--border-hairline)] text-[var(--text-secondary)] font-medium text-xs rounded-pill hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    Go to Radar (Tasks Paused Until KYC)
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}