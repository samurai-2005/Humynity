import { Loader2 } from "lucide-react";

interface StepExtractingProps {
  fileName: string;
  /** Share of the resume's pages read so far, 0-100. */
  progress: number;
}

export function StepExtracting({ fileName, progress }: StepExtractingProps) {
  return (
    <div className="p-10 sm:p-14 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] flex flex-col items-center justify-center text-center gap-5 min-h-[340px]">
      <div className="w-16 h-16 rounded-full border-[1.5px] border-[#0A0A0A] bg-[#FFF200] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#0A0A0A] animate-spin" />
      </div>

      <div className="space-y-2 max-w-md">
        <span className="inline-flex px-2.5 py-0.5 rounded-pill bg-[#00AEEF]/20 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wider">
          Step 2 of 4
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0A0A0A]">
          Reading your resume...
        </h2>
        <p className="text-xs font-mono text-[#0A0A0A]/65 truncate max-w-xs mx-auto">
          {fileName}
        </p>
      </div>

      <div className="w-full max-w-sm space-y-2 pt-2">
        <div className="w-full h-3 rounded-pill bg-[#0A0A0A]/10 border border-[#0A0A0A] overflow-hidden">
          <div
            className="h-full bg-[#00AEEF] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-[11px] font-medium text-[#0A0A0A]/55">
          Looking for skills that match our specialist domains.
        </p>
      </div>
    </div>
  );
}
