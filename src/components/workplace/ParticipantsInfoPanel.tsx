"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, ShieldCheck, Star } from "lucide-react";
import { formatINR, parseRating } from "@/components/ui/format";
import { ROLE_LABELS, type WorkplaceRole } from "@/components/workplace/types";
import { createClient } from "@/lib/supabase/client";

interface SpecialistRow {
  worker_id: string;
  skills: string[] | null;
  rating_avg: number | string | null;
  tasks_completed: number | null;
  tier: string | null;
  is_pan_verified: boolean | null;
}

interface ParticipantsInfoPanelProps {
  currentRole: WorkplaceRole;
  posterId: string;
  workerId: string | null;
  budget: number;
  escrowLabel: string;
  previewSubmitted: boolean;
  sourceSubmitted: boolean;
}

function ParticipantCard({
  role,
  isSelf,
  username,
  children,
}: {
  role: WorkplaceRole;
  isSelf: boolean;
  username?: string;
  children: React.ReactNode;
}) {
  const fill = role === "specialist" ? "bg-[#FFF200]" : "bg-[#00AEEF]";
  return (
    <div
      className={`p-5 rounded-panel border-[1.5px] border-[#0A0A0A] space-y-3 ${
        role === "specialist" ? "bg-[#FFF200]/25" : "bg-[#00AEEF]/10"
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className={`w-12 h-12 rounded-full border-[1.5px] border-[#0A0A0A] flex items-center justify-center font-bold text-sm shrink-0 ${fill}`}
        >
          {ROLE_LABELS[role].slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h3 className="font-serif text-lg font-bold leading-tight">
            {ROLE_LABELS[role]}
            {isSelf && <span className="text-xs font-sans font-medium text-[#0A0A0A]/65"> (you)</span>}
          </h3>
          {username && <p className="text-[11px] font-mono text-[#0A0A0A]/65 truncate">@{username}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function SpecialistStats({ workerId }: { workerId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [row, setRow] = useState<SpecialistRow | null>(null);

  useEffect(() => {
    let isMounted = true;
    supabase
      .from("workers")
      .select("worker_id, skills, rating_avg, tasks_completed, tier, is_pan_verified")
      .eq("worker_id", workerId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error("[Participants] Specialist load error:", error);
        if (isMounted) setRow(data as SpecialistRow | null);
      });
    return () => {
      isMounted = false;
    };
  }, [supabase, workerId]);

  // Also hides the previous specialist's stats while a reassigned gig loads the new one.
  if (row?.worker_id !== workerId) return null;

  const rating = parseRating(row.rating_avg);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#0A0A0A]/75">
        <span className="inline-flex items-center gap-1 font-bold text-[#0A0A0A]">
          <Star className="w-3.5 h-3.5 fill-[#FFF200] text-[#0A0A0A]" />
          {rating ? rating.toFixed(2) : "New"}
        </span>
        <span>{row.tasks_completed ?? 0} tasks</span>
        {row.tier && <span>{row.tier}</span>}
        {row.is_pan_verified && (
          <span className="inline-flex items-center gap-1 font-sans font-bold text-[#0A0A0A]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#0086E6]" />
            PAN verified
          </span>
        )}
      </div>
      {Array.isArray(row.skills) && row.skills.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#0A0A0A]/15">
          {row.skills.slice(0, 8).map((skill) => (
            <span
              key={skill}
              className="px-2 py-0.5 rounded-pill border border-[#0A0A0A]/25 bg-white text-[11px] font-semibold"
            >
              {skill}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/** Public usernames of both participants, keyed by user id. */
function useUsernames(posterId: string, workerId: string | null): Record<string, string> {
  const supabase = useMemo(() => createClient(), []);
  const [usernames, setUsernames] = useState<Record<string, string>>({});

  useEffect(() => {
    let isMounted = true;
    supabase
      .from("profiles")
      .select("id, username")
      .in("id", workerId ? [posterId, workerId] : [posterId])
      .then(({ data, error }) => {
        if (error) console.error("[Participants] Profile load error:", error);
        if (isMounted && data) {
          setUsernames(
            Object.fromEntries(data.filter((row) => row.username).map((row) => [row.id, row.username]))
          );
        }
      });
    return () => {
      isMounted = false;
    };
  }, [supabase, posterId, workerId]);

  return usernames;
}

/** Escrow summary and both participants. Shows usernames only, because workplaces keep legal names private. */
export function ParticipantsInfoPanel({
  currentRole,
  posterId,
  workerId,
  budget,
  escrowLabel,
  previewSubmitted,
  sourceSubmitted,
}: ParticipantsInfoPanelProps) {
  const usernames = useUsernames(posterId, workerId);
  const deliverables = [
    { label: "Preview deliverable", submitted: previewSubmitted },
    { label: "Source deliverable", submitted: sourceSubmitted },
  ];

  return (
    <aside className="space-y-4">
      <div className="p-5 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#0A0A0A]/75">
            {currentRole === "client" ? "Expert budget" : "Your reward"}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-[#FFF200] text-[11px] font-bold">
            <ShieldCheck className="w-3 h-3" />
            {escrowLabel}
          </span>
        </div>
        <p className="font-mono text-3xl font-bold text-[#0A0A0A]">{formatINR(budget)}</p>

        <ul className="pt-3 border-t border-[#0A0A0A]/15 space-y-1.5">
          {deliverables.map(({ label, submitted }) => (
            <li key={label} className="text-xs text-[#0A0A0A]/80 flex items-center gap-2">
              {submitted ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00AEEF] shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-[#0A0A0A]/35 shrink-0" />
              )}
              <span>
                {label}: {submitted ? "submitted" : "pending"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <ParticipantCard
        role="client"
        isSelf={currentRole === "client"}
        username={usernames[posterId]}
      >
        <p className="text-xs text-[#0A0A0A]/80">
          Reviews the deliverables and decides when escrow is released.
        </p>
      </ParticipantCard>

      <ParticipantCard
        role="specialist"
        isSelf={currentRole === "specialist"}
        username={workerId ? usernames[workerId] : undefined}
      >
        {workerId ? (
          <SpecialistStats workerId={workerId} />
        ) : (
          <p className="text-xs text-[#0A0A0A]/80">No expert is assigned yet.</p>
        )}
      </ParticipantCard>
    </aside>
  );
}
