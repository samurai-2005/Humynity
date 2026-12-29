"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import {
  CARD_CLASS,
  ErrorNote,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  StepHeading,
} from "@/components/onboarding/ui";
import { SkillSelector } from "@/components/skills/SkillSelector";
import { WORK_AREAS } from "@/lib/constants/categories";
import { getCatalogSkills } from "@/lib/constants/skills";

const AGREEMENT = [
  {
    title: "Your expertise",
    body: "The domains and skills you list reflect work you can really do. False claims, or abandoning accepted tasks, can lead to demotion or removal.",
  },
  {
    title: "Escrow and delivery",
    body: "The buyer's payment is held while you work. You're paid to your linked account after the buyer approves your delivery.",
  },
  {
    title: "Privacy and conduct",
    body: "Keep communication and deliveries inside the workplace. Don't exchange phone numbers, personal emails, or social profiles.",
  },
  {
    title: "KYC and tax",
    body: "Payouts need a verified PAN and a bank account or UPI ID. Tax is deducted at source as the law requires.",
  },
];

interface StepDomainSkillsProps {
  categories: string[];
  skills: string[];
  termsAccepted: boolean;
  notice: string | null;
  onCategoriesChange: (categories: string[]) => void;
  onSkillsChange: (skills: string[]) => void;
  onTermsChange: (accepted: boolean) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function StepDomainSkills({
  categories,
  skills,
  termsAccepted,
  notice,
  onCategoriesChange,
  onSkillsChange,
  onTermsChange,
  onBack,
  onContinue,
}: StepDomainSkillsProps) {
  const [error, setError] = useState<string | null>(null);

  const toggleCategory = (label: string) => {
    if (!categories.includes(label)) {
      onCategoriesChange([...categories, label]);
      return;
    }
    const remaining = categories.filter((item) => item !== label);
    // Drop only this domain's skills, and keep any that another chosen domain also lists.
    const stillListed = new Set(getCatalogSkills(remaining));
    const removed = new Set(getCatalogSkills([label]).filter((skill) => !stillListed.has(skill)));
    onCategoriesChange(remaining);
    onSkillsChange(skills.filter((skill) => !removed.has(skill)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError =
      categories.length === 0
        ? "Choose at least one domain."
        : skills.length === 0
        ? "Add at least one skill."
        : !termsAccepted
        ? "Accept the Specialist Agreement to continue."
        : null;
    setError(validationError);
    if (!validationError) onContinue();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className={CARD_CLASS}>
      <StepHeading
        title="Confirm your domains and skills"
        description="You only receive tasks from the domains you choose. Your skills decide how high you rank for each one."
      />

      {notice && (
        <p role="status" className="p-3.5 rounded-input border border-[#0A0A0A]/25 bg-[#00AEEF]/10 text-xs font-medium">
          {notice}
        </p>
      )}

      <fieldset>
        <legend className="text-sm font-bold mb-3">Domains ({categories.length} selected)</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {WORK_AREAS.map((area) => {
            const selected = categories.includes(area.label);
            return (
              <button
                key={area.slug}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleCategory(area.label)}
                className={`p-3.5 rounded-card border-[1.5px] text-left flex items-start gap-3 cursor-pointer ${
                  selected
                    ? "border-[#0A0A0A] bg-[#FFF200]/45"
                    : "border-[#0A0A0A]/25 bg-white hover:border-[#0A0A0A]"
                }`}
              >
                <span
                  className={`w-5 h-5 mt-0.5 rounded-md border-[1.5px] border-[#0A0A0A] flex items-center justify-center shrink-0 ${
                    selected ? "bg-[#0A0A0A] text-white" : "bg-white"
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                </span>
                <span>
                  <span className="block text-sm font-bold">{area.label}</span>
                  <span className="block text-[11px] text-[#0A0A0A]/65 leading-relaxed">{area.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {categories.length > 0 && (
        <fieldset>
          <legend className="text-sm font-bold mb-3">Skills ({skills.length} selected)</legend>
          <SkillSelector categories={categories} selected={skills} onChange={onSkillsChange} />
        </fieldset>
      )}

      <div className="rounded-card border border-[#0A0A0A]/25 overflow-hidden">
        <details>
          <summary className="p-4 text-xs font-bold cursor-pointer">Read the Specialist Agreement</summary>
          <div className="px-4 pb-4 space-y-3">
            {AGREEMENT.map((item) => (
              <div key={item.title} className="text-xs leading-relaxed">
                <p className="font-bold">{item.title}</p>
                <p className="text-[#0A0A0A]/75">{item.body}</p>
              </div>
            ))}
          </div>
        </details>
        <label className="p-4 border-t border-[#0A0A0A]/15 flex items-start gap-3 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => onTermsChange(e.target.checked)}
            className="w-5 h-5 accent-[#00AEEF] shrink-0"
          />
          <span className="leading-relaxed">
            I accept the Specialist Agreement and confirm that my domains and skills are accurate.
          </span>
        </label>
      </div>

      {error && <ErrorNote message={error} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className={SECONDARY_BUTTON_CLASS}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <button type="submit" className={PRIMARY_BUTTON_CLASS}>
          Continue to skill test
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
}
