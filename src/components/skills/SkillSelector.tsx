"use client";

import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { getCatalogSkills } from "@/lib/constants/skills";

const COLLAPSED_COUNT = 24;
const MAX_SKILL_LENGTH = 50;

interface SkillSelectorProps {
  /** Canonical category labels whose catalogues are offered. */
  categories: string[];
  selected: string[];
  onChange: (skills: string[]) => void;
}

/** Selected skill chips plus a searchable catalogue. Unlisted skills can be typed in. */
export function SkillSelector({ categories, selected, onChange }: SkillSelectorProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);

  const catalog = useMemo(() => getCatalogSkills(categories), [categories]);
  const trimmed = query.trim();
  const isSelected = (skill: string) =>
    selected.some((item) => item.toLowerCase() === skill.toLowerCase());

  const available = catalog.filter(
    (skill) => !isSelected(skill) && skill.toLowerCase().includes(trimmed.toLowerCase())
  );
  const visible = expanded || trimmed ? available : available.slice(0, COLLAPSED_COUNT);
  const canAddCustom =
    trimmed.length > 0 &&
    !isSelected(trimmed) &&
    !catalog.some((skill) => skill.toLowerCase() === trimmed.toLowerCase());

  const add = (skill: string) => {
    if (!isSelected(skill)) onChange([...selected, skill]);
  };

  const addFromQuery = () => {
    if (!trimmed) return;
    // Prefer the catalogue's spelling, because matching compares skill names.
    add(catalog.find((skill) => skill.toLowerCase() === trimmed.toLowerCase()) ?? trimmed);
    setQuery("");
  };

  return (
    <div className="space-y-3">
      <div className="min-h-12 p-2.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white flex flex-wrap items-center gap-2">
        {selected.length === 0 ? (
          <span className="px-1 text-xs text-[#0A0A0A]/60">No skills added yet. Pick from the list below.</span>
        ) : (
          selected.map((skill) => (
            <button
              key={skill}
              type="button"
              aria-label={`Remove ${skill}`}
              onClick={() => onChange(selected.filter((item) => item !== skill))}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-pill border border-[#0A0A0A] bg-[#FFF200] text-xs font-bold cursor-pointer hover:bg-[#F5E700]"
            >
              {skill}
              <X className="w-3 h-3" />
            </button>
          ))
        )}
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#0A0A0A]/50" />
          <input
            type="text"
            aria-label="Search or add a skill"
            value={query}
            maxLength={MAX_SKILL_LENGTH}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addFromQuery();
              }
            }}
            placeholder="Search skills or type your own"
            className="w-full h-11 pl-10 pr-3.5 rounded-input border-[1.5px] border-[#0A0A0A]/35 focus:border-[#0A0A0A] bg-white text-sm"
          />
        </div>
        {canAddCustom && (
          <button
            type="button"
            onClick={addFromQuery}
            className="h-11 px-4 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold cursor-pointer shrink-0"
          >
            Add skill
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto">
        {visible.map((skill) => (
          <button
            key={skill}
            type="button"
            onClick={() => add(skill)}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-pill border border-[#0A0A0A]/30 bg-white text-xs font-medium cursor-pointer hover:border-[#0A0A0A] hover:bg-[#FFF200]/30"
          >
            <Plus className="w-3 h-3" />
            {skill}
          </button>
        ))}
        {visible.length === 0 && (
          <p className="text-xs text-[#0A0A0A]/60">
            {canAddCustom ? "Not in our list. Use Add skill to include it." : "No more skills to show."}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
        {!trimmed && available.length > COLLAPSED_COUNT && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="underline decoration-[#00AEEF] decoration-2 underline-offset-4 cursor-pointer"
          >
            {expanded ? "Show fewer" : `Show all ${available.length}`}
          </button>
        )}
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[#EC008C] underline underline-offset-4 cursor-pointer"
          >
            Clear selected
          </button>
        )}
      </div>
    </div>
  );
}
