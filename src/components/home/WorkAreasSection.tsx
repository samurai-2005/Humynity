"use client";

import { useState } from "react";
import Link from "next/link";
import { getCreateTaskHref, WORK_AREAS } from "@/lib/constants/categories";

export function WorkAreasSection() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <section className="w-full mb-16 text-left">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="work-areas-grid"
        className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-[#0A0A0A] mb-4 cursor-pointer select-none"
      >
        <span
          aria-hidden="true"
          className={`inline-block text-[11px] leading-none transition-transform duration-150 ${
            isOpen ? "rotate-0" : "-rotate-90"
          }`}
        >
          ▼
        </span>
        <span>All {WORK_AREAS.length} areas of work</span>
      </button>

      {isOpen && (
        <div
          id="work-areas-grid"
          className="flex flex-wrap gap-2.5 sm:gap-3"
        >
          {WORK_AREAS.map((area) => (
            <Link
              key={area.slug}
              href={getCreateTaskHref(area)}
              className="rounded-none border border-[#0A0A0A] bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#0A0A0A] cursor-pointer hover:bg-[#FFF200]/30 active:bg-[#FFF200]/60 transition-colors"
            >
              {area.label}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
