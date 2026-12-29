import { Check } from "lucide-react";

const STEPS = ["Resume", "Parse & Confirm", "Skill Test", "Payment & PAN KYC"];

/** Shared four-stage header. `current` is 1-based. */
export function OnboardingProgress({ current }: { current: number }) {
  return (
    <div className="space-y-3">
      <p className="sm:hidden text-xs font-bold">
        Step {current} of {STEPS.length}: {STEPS[current - 1]}
      </p>
      <ol aria-label="Onboarding progress" className="flex">
        {STEPS.map((label, idx) => {
          const number = idx + 1;
          const isDone = number < current;
          const isCurrent = number === current;
          return (
            <li
              key={label}
              aria-current={isCurrent ? "step" : undefined}
              className="relative flex-1 flex flex-col items-center gap-2 text-center"
            >
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-4 right-1/2 w-full h-[2px] ${
                    number <= current ? "bg-[#0A0A0A]" : "bg-[#0A0A0A]/20"
                  }`}
                />
              )}
              <span
                className={`relative w-8 h-8 rounded-full border-[1.5px] flex items-center justify-center font-mono text-xs font-bold ${
                  isDone
                    ? "bg-[#FFF200] border-[#0A0A0A]"
                    : isCurrent
                    ? "bg-[#0A0A0A] border-[#0A0A0A] text-white"
                    : "bg-white border-[#0A0A0A]/30 text-[#0A0A0A]/60"
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : number}
              </span>
              <span
                className={`sr-only sm:not-sr-only text-xs ${
                  isCurrent ? "font-bold" : "font-medium text-[#0A0A0A]/65"
                }`}
              >
                {label}
                {isDone && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
