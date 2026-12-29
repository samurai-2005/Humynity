import { Loader2 } from "lucide-react";
import { CARD_CLASS, TEXT_BUTTON_CLASS } from "@/components/onboarding/ui";

interface StepExtractingProps {
  fileName: string;
  /** Share of the resume's pages read so far, 0-100. */
  progress: number;
  onCancel: () => void;
}

export function StepExtracting({ fileName, progress, onCancel }: StepExtractingProps) {
  return (
    <div className={`${CARD_CLASS} min-h-[380px] flex flex-col items-center justify-center text-center`}>
      <div className="w-16 h-16 rounded-full border-[1.5px] border-[#0A0A0A] bg-[#FFF200] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
      <div className="space-y-2 max-w-full" role="status">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold">
          Please wait while parsing your resume...
        </h1>
        <p className="text-sm text-[#0A0A0A]/70">We&apos;re picking out your domains and skills.</p>
        <p className="text-xs font-mono text-[#0A0A0A]/65 truncate max-w-xs mx-auto">{fileName}</p>
      </div>
      <div
        role="progressbar"
        aria-label="Resume pages read"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        className="w-full max-w-sm h-3 rounded-pill bg-[#0A0A0A]/10 border border-[#0A0A0A] overflow-hidden"
      >
        <div className="h-full bg-[#00AEEF] transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>
      <button type="button" onClick={onCancel} className={TEXT_BUTTON_CLASS}>
        Cancel and choose skills manually
      </button>
    </div>
  );
}
