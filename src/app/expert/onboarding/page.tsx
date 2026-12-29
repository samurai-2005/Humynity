"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type AuthUser } from "@/components/auth/AuthProvider";
import { submitKyc, type KycValues } from "@/components/onboarding/kyc";
import { OnboardingProgress } from "@/components/onboarding/OnboardingProgress";
import { readResumeText, suggestFromResume } from "@/components/onboarding/resume";
import type { SkillTestResult } from "@/components/onboarding/skill-test";
import { StepCvUpload } from "@/components/onboarding/StepCvUpload";
import { StepDomainSkills } from "@/components/onboarding/StepDomainSkills";
import { StepExtracting } from "@/components/onboarding/StepExtracting";
import { StepKycVerification } from "@/components/onboarding/StepKycVerification";
import { StepSkillTest } from "@/components/onboarding/StepSkillTest";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { toStringList } from "@/components/ui/format";
import { findWorkArea } from "@/lib/constants/categories";
import { SKILLS_BY_CATEGORY } from "@/lib/constants/skills";
import { createClient } from "@/lib/supabase/client";

type Step = "resume" | "extracting" | "skills" | "test" | "kyc";

/** Confirming the extracted skills belongs to the parsing stage, so both share a number. */
const STAGE_NUMBER: Record<Step, number> = {
  resume: 1,
  extracting: 2,
  skills: 2,
  test: 3,
  kyc: 4,
};

/** Most resumes parse almost instantly. Keeps the loading screen up long enough to read. */
const MIN_PARSING_MS = 1500;

const WORKER_COLUMNS = "worker_id, categories, skills, terms_accepted, is_pan_verified, account_holder_name";

interface WorkerRow {
  worker_id: string;
  categories: unknown;
  skills: unknown;
  terms_accepted: boolean | null;
  is_pan_verified: boolean | null;
  account_holder_name: string | null;
}

function OnboardingFlow({ user, initialWorker }: { user: AuthUser; initialWorker: WorkerRow | null }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [worker, setWorker] = useState(initialWorker);
  const [categories, setCategories] = useState<string[]>(() =>
    // Only canonical labels, because dispatch matches categories exactly.
    toStringList(initialWorker?.categories).flatMap((value) => findWorkArea(value)?.label ?? [])
  );
  const [skills, setSkills] = useState<string[]>(() => toStringList(initialWorker?.skills));
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [step, setStep] = useState<Step>("resume");

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<SkillTestResult | null>(null);
  const readId = useRef(0);

  const goTo = (next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const handleReadResume = async () => {
    if (!resumeFile) return;
    const id = ++readId.current;
    setReadProgress(0);
    goTo("extracting");

    let nextNotice: string;
    try {
      const [text] = await Promise.all([
        readResumeText(resumeFile, (percent) => {
          if (id === readId.current) setReadProgress(percent);
        }),
        new Promise((resolve) => setTimeout(resolve, MIN_PARSING_MS)),
      ]);
      if (id !== readId.current) return;
      const suggestion = suggestFromResume(text, SKILLS_BY_CATEGORY);
      if (suggestion.skills.length > 0) {
        setCategories((prev) => Array.from(new Set([...prev, ...suggestion.categories])));
        setSkills((prev) => Array.from(new Set([...prev, ...suggestion.skills])));
        setTestResult(null);
        nextNotice = `We found ${suggestion.skills.length} matching skills in your resume. Remove any that don't apply and add what's missing.`;
      } else {
        nextNotice = "We couldn't find matching skills in this PDF. Please choose them below.";
      }
    } catch (err) {
      if (id !== readId.current) return;
      console.error("[Onboarding] Resume read error:", err);
      nextNotice = "We couldn't read this PDF. Please choose your skills below.";
    }
    setNotice(nextNotice);
    goTo("skills");
  };

  const skipResume = () => {
    readId.current += 1; // Ignore a read that is still running.
    setNotice(
      worker && skills.length > 0 ? "We filled in what you saved earlier. Update anything that has changed." : null
    );
    goTo("skills");
  };

  /**
   * Creates the worker row with radar offline. The KYC APIs only update an existing row, so this runs first.
   * A row that already exists keeps its standing and capacity.
   */
  const saveProfile = async () => {
    if (!testResult?.tier) throw new Error("Pass the skill test before you continue.");
    const profile = {
      categories,
      skills,
      test_score: testResult.testScore,
      tier: testResult.tier,
      terms_accepted: true,
      terms_accepted_at: new Date().toISOString(),
      is_online: false,
    };
    const { data, error } = await (worker
      ? supabase.from("workers").update(profile).eq("worker_id", user.id)
      : supabase
          .from("workers")
          .upsert({ worker_id: user.id, capacity: 1, standing: "good", ...profile })
    )
      .select(WORKER_COLUMNS)
      .maybeSingle();
    if (error || !data) {
      console.error("[Onboarding] Profile save error:", error);
      throw new Error("We couldn't save your profile. Please try again.");
    }
    setWorker(data as WorkerRow);
  };

  const handleSubmitKyc = async (values: KycValues) => {
    await saveProfile();
    await submitKyc(supabase, user.id, values);
    const { data, error } = await supabase
      .from("workers")
      .update({ is_online: true })
      .eq("worker_id", user.id)
      .select("is_online")
      .maybeSingle();
    // KYC is saved by now, so don't ask for it again: the /expert switch can still turn radar on.
    if (error || !data) console.error("[Onboarding] Go online error:", error);
    router.replace("/expert");
  };

  const handleFinishLater = async () => {
    await saveProfile();
    router.replace("/expert");
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-8">
      <OnboardingProgress current={STAGE_NUMBER[step]} />

      {step === "resume" && (
        <StepCvUpload
          selectedFile={resumeFile}
          onFileChange={setResumeFile}
          onContinue={handleReadResume}
          onSkip={skipResume}
        />
      )}

      {step === "extracting" && resumeFile && (
        <StepExtracting fileName={resumeFile.name} progress={readProgress} onCancel={skipResume} />
      )}

      {step === "skills" && (
        <StepDomainSkills
          categories={categories}
          skills={skills}
          termsAccepted={termsAccepted}
          notice={notice}
          onCategoriesChange={(next) => {
            setCategories(next);
            setTestResult(null); // The test covers the chosen domains.
          }}
          onSkillsChange={setSkills}
          onTermsChange={setTermsAccepted}
          onBack={() => goTo("resume")}
          onContinue={() => goTo("test")}
        />
      )}

      {step === "test" && (
        <StepSkillTest
          domains={categories}
          result={testResult}
          onResult={setTestResult}
          onContinue={() => goTo("kyc")}
          onBack={() => goTo("skills")}
        />
      )}

      {step === "kyc" && (
        <StepKycVerification
          defaultName={worker?.account_holder_name || user.fullName}
          panVerified={worker?.is_pan_verified === true}
          onSubmit={handleSubmitKyc}
          onFinishLater={handleFinishLater}
          onBack={() => goTo("test")}
        />
      )}
    </div>
  );
}

export default function ExpertOnboardingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [loaded, setLoaded] = useState<{ worker: WorkerRow | null } | "error" | null>(null);

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    supabase
      .from("workers")
      .select(WORKER_COLUMNS)
      .eq("worker_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (data?.terms_accepted) {
          router.replace("/expert");
          return;
        }
        // Never treat a failed read as "new expert": saving would then reset standing and capacity.
        if (error) console.error("[Onboarding] Profile load error:", error);
        setLoaded(error ? "error" : { worker: data as WorkerRow | null });
      });
    return () => {
      isMounted = false;
    };
  }, [router, supabase, userId]);

  if (!user || !loaded) return <LoadingCard label="Loading your expert profile..." />;
  if (loaded === "error") {
    return <ErrorCard message="We couldn't load your expert profile. Please refresh the page." />;
  }
  return <OnboardingFlow key={user.id} user={user} initialWorker={loaded.worker} />;
}
