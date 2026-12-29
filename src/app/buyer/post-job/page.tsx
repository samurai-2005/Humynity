"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { EscrowBreakdown } from "@/components/checkout/EscrowBreakdown";
import { MIN_BUDGET_INR } from "@/components/checkout/escrow";
import { readTaskDraft, saveTaskDraft } from "@/components/checkout/task-draft";
import { LoadingCard } from "@/components/profile/WorkerState";
import { SkillSelector } from "@/components/skills/SkillSelector";
import { findWorkArea, WORK_AREAS } from "@/lib/constants/categories";
import { TASK_TEMPLATES, type TaskTemplate } from "@/lib/constants/task-templates";

const MIN_HOURS = 2;
const MAX_HOURS = 168;
const INPUT_CLASS =
  "w-full h-11 px-3.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white text-sm";

function PostJobForm({ userId }: { userId: string }) {
  const router = useRouter();
  const requestedArea = findWorkArea(useSearchParams().get("category"));

  // A saved draft is restored unless the link asks for a different category.
  const [draft] = useState(() => {
    const saved = readTaskDraft(userId);
    return saved && (!requestedArea || requestedArea.label === saved.category) ? saved : null;
  });

  const [category, setCategory] = useState(
    draft?.category ?? requestedArea?.label ?? WORK_AREAS[0].label
  );
  const [title, setTitle] = useState(draft?.title ?? "");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [deliverables, setDeliverables] = useState(draft?.deliverables ?? "");
  const [skills, setSkills] = useState<string[]>(draft?.skills ?? []);
  const [budget, setBudget] = useState(String(draft?.budgetInr ?? 1000));
  const [hours, setHours] = useState(String(draft?.timeLimitHours ?? 3));
  const [error, setError] = useState<string | null>(null);

  const budgetInr = Math.floor(Number(budget)) || 0;
  const timeLimitHours = Math.floor(Number(hours)) || 0;

  const handleCategoryChange = (next: string) => {
    setCategory(next);
    setSkills([]);
  };

  const applyTemplate = (template: TaskTemplate) => {
    setTitle(template.title);
    setDescription(template.description);
    setBudget(String(template.suggestedBudget));
    setHours(String(template.timeLimitHours));
    setSkills(template.skills);
    setError(null);
  };

  const getValidationError = (): string | null => {
    if (title.trim().length < 6) return "Add a task title of at least 6 characters.";
    if (description.trim().length < 15) return "Describe the task in at least 15 characters.";
    if (skills.length === 0) return "Add at least one skill so we can rank the right experts.";
    if (budgetInr < MIN_BUDGET_INR) return `The minimum budget is ₹${MIN_BUDGET_INR}.`;
    if (timeLimitHours < MIN_HOURS || timeLimitHours > MAX_HOURS) {
      return `Choose a timeline between ${MIN_HOURS} and ${MAX_HOURS} hours.`;
    }
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = getValidationError();
    setError(validationError);
    if (validationError) return;

    saveTaskDraft({
      posterId: userId,
      category,
      title: title.trim(),
      description: description.trim(),
      deliverables: deliverables.trim(),
      skills,
      budgetInr,
      timeLimitHours,
    });
    router.push("/buyer/payment");
  };

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold">Post your job brief</h1>
        <span className="px-3 py-1 rounded-pill border border-[#0A0A0A] bg-[#FFF200] text-xs font-bold w-fit">
          {category}
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 p-5 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-6">
          <div className="space-y-1.5">
            <label htmlFor="job-category" className="text-xs font-bold">
              Category
            </label>
            <select
              id="job-category"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={`${INPUT_CLASS} font-medium`}
            >
              {WORK_AREAS.map((area) => (
                <option key={area.slug} value={area.label}>
                  {area.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold block">
              Start from a template <span className="font-medium text-[#0A0A0A]/60">(optional)</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {(TASK_TEMPLATES[category] ?? []).map((template) => (
                <button
                  key={template.label}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className={`min-h-9 px-3.5 py-1.5 rounded-pill border text-xs font-bold cursor-pointer ${
                    title === template.title
                      ? "border-[#0A0A0A] bg-[#FFF200]"
                      : "border-[#0A0A0A]/30 bg-white hover:border-[#0A0A0A]"
                  }`}
                >
                  {template.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="job-title" className="text-xs font-bold">
              Task title
            </label>
            <input
              id="job-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Review our checkout page for security issues"
              className={INPUT_CLASS}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="job-desc" className="text-xs font-bold">
              Brief and context
            </label>
            <textarea
              id="job-desc"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What's the problem, what should the result look like, and what should the expert know first?"
              className="w-full p-3.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white text-sm resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="job-deliverables" className="text-xs font-bold">
              Expected deliverables{" "}
              <span className="font-medium text-[#0A0A0A]/60">(optional, separate with commas)</span>
            </label>
            <textarea
              id="job-deliverables"
              rows={2}
              value={deliverables}
              onChange={(e) => setDeliverables(e.target.value)}
              placeholder="e.g. Annotated PR review, list of fixes, short summary"
              className="w-full p-3.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white text-sm resize-y"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold mb-2">Required skills ({skills.length})</legend>
            <SkillSelector
              key={category}
              categories={[category]}
              selected={skills}
              onChange={setSkills}
            />
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="job-budget" className="text-xs font-bold">
                Expert budget (₹)
              </label>
              <input
                id="job-budget"
                type="number"
                min={MIN_BUDGET_INR}
                step={100}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className={`${INPUT_CLASS} font-mono font-bold`}
              />
              <p className="text-[11px] text-[#0A0A0A]/65">Minimum ₹{MIN_BUDGET_INR}</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="job-timeline" className="text-xs font-bold">
                Time to deliver (hours)
              </label>
              <input
                id="job-timeline"
                type="number"
                min={MIN_HOURS}
                max={MAX_HOURS}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className={`${INPUT_CLASS} font-mono font-bold`}
              />
              <p className="text-[11px] text-[#0A0A0A]/65">The clock starts when an expert accepts.</p>
            </div>
          </div>
        </div>

        <aside className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-5 lg:sticky lg:top-24">
          <h2 className="font-serif text-xl font-bold">Your total</h2>
          <EscrowBreakdown budgetInr={budgetInr} />
          <p className="p-3 rounded-input bg-[#00AEEF]/10 border border-[#0A0A0A]/20 flex items-start gap-2 text-[11px] text-[#0A0A0A]/80">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Your payment is held until you approve the delivered work.</span>
          </p>
          {error && (
            <p role="alert" className="p-3 rounded-input border border-[#EC008C] bg-[#EC008C]/10 text-xs font-semibold text-[#EC008C]">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn-tactile w-full h-12 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-[#0A0A0A] text-sm font-bold shadow-[0_2px_0_#0A0A0A] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Continue to payment
            <ArrowRight className="w-4 h-4" />
          </button>
        </aside>
      </form>
    </div>
  );
}

function PostJobContent() {
  const { user } = useAuth();
  const category = useSearchParams().get("category") ?? "";
  if (!user) return null;
  return <PostJobForm key={category} userId={user.id} />;
}

export default function BuyerPostJobPage() {
  return (
    <Suspense fallback={<LoadingCard label="Loading the brief form..." />}>
      <PostJobContent />
    </Suspense>
  );
}
