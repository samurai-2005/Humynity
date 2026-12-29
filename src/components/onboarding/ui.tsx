import { AlertCircle } from "lucide-react";

export const CARD_CLASS =
  "p-5 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-6";
export const INPUT_CLASS =
  "w-full h-11 px-3.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white text-sm";
export const PRIMARY_BUTTON_CLASS =
  "btn-tactile min-h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
export const SECONDARY_BUTTON_CLASS =
  "min-h-11 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
export const TEXT_BUTTON_CLASS =
  "min-h-11 px-2 text-xs font-bold underline underline-offset-4 decoration-[#00AEEF] decoration-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";

export function StepHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-1.5">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">{title}</h1>
      <p className="text-xs sm:text-sm text-[#0A0A0A]/70 leading-relaxed">{description}</p>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="p-3.5 rounded-input border border-[#EC008C] bg-[#EC008C]/10 flex items-start gap-2.5 text-xs font-semibold text-[#EC008C]"
    >
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}
