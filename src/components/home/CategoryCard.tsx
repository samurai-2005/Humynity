import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCreateTaskHref, type WORK_AREAS } from "@/lib/constants/categories";

const ACCENT_CLASS = {
  yellow: "bg-[#FFF200]",
  magenta: "bg-[#EC008C]",
  cyan: "bg-[#00AEEF]",
} as const;

interface CategoryCardProps {
  area: (typeof WORK_AREAS)[number];
  /** Short fact in the card footer, e.g. "28 skills". */
  meta: string;
}

/** Starts a task in one work area. Shared by the home page and the Buyer Hub. */
export function CategoryCard({ area, meta }: CategoryCardProps) {
  return (
    <Link
      href={getCreateTaskHref(area)}
      className="group h-full p-5 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] text-left flex flex-col justify-between gap-4 hover:bg-[#FFF200]/10"
    >
      <div className="space-y-2">
        <span
          aria-hidden="true"
          className={`block w-9 h-2 rounded-pill border border-[#0A0A0A] ${ACCENT_CLASS[area.accent]}`}
        />
        <h3 className="font-serif text-lg font-bold">{area.label}</h3>
        <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">{area.description}</p>
      </div>
      <div className="pt-3 border-t border-[#0A0A0A]/15 flex items-center justify-between text-xs font-bold">
        <span className="font-mono">{meta}</span>
        <span className="inline-flex items-center gap-1 transition-transform group-hover:translate-x-0.5">
          Select
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </Link>
  );
}
