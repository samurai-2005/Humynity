"use client";

import { Radio } from "lucide-react";

interface RadarPulseProps {
  active?: boolean;
  tone?: "cyan" | "yellow" | "magenta";
  label?: string;
}

export function RadarPulse({
  active = true,
  tone = "cyan",
  label,
}: RadarPulseProps) {
  const ringClass =
    tone === "yellow"
      ? "border-[#FFF200]"
      : tone === "magenta"
      ? "border-[#EC008C]"
      : "border-[#00AEEF]";

  const coreClass =
    tone === "yellow"
      ? "bg-[#FFF200] text-[#0A0A0A]"
      : tone === "magenta"
      ? "bg-[#EC008C] text-white"
      : "bg-[#00AEEF] text-[#0A0A0A]";

  return (
    <div className="flex flex-col items-center justify-center gap-4">
      <div className="relative w-32 h-32 flex items-center justify-center">
        {active && (
          <>
            <span
              className={`absolute inset-0 rounded-full border-2 ${ringClass} animate-radar-ring`}
            />
            <span
              className={`absolute inset-3 rounded-full border-2 ${ringClass} animate-radar-ring`}
              style={{ animationDelay: "0.65s" }}
            />
            <span
              className={`absolute inset-6 rounded-full border ${ringClass} animate-radar-ring`}
              style={{ animationDelay: "1.3s" }}
            />
          </>
        )}
        <div
          className={`relative w-16 h-16 rounded-full border-[1.5px] border-[#0A0A0A] shadow-[0_3px_0_#0A0A0A] flex items-center justify-center ${coreClass}`}
        >
          <Radio className={`w-7 h-7 ${active ? "animate-pulse" : ""}`} />
        </div>
      </div>
      {label && (
        <span className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A]/75">
          {label}
        </span>
      )}
    </div>
  );
}
