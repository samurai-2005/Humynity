"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Sparkles, Wrench } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { CategoryCard } from "@/components/home/CategoryCard";
import { formatINR, formatShortDate } from "@/components/ui/format";
import { WORK_AREAS } from "@/lib/constants/categories";
import { SKILLS_BY_CATEGORY } from "@/lib/constants/skills";
import { createClient } from "@/lib/supabase/client";
import type { BuyerGigRow } from "@/lib/types";

/** Status label and next step for a posted task. */
function describeGig(gig: BuyerGigRow): { label: string; tone: string; href: string; cta: string } {
  const workplace = `/workplace/${gig.id}`;
  const radar = `/buyer/radar?gigId=${gig.id}`;
  switch (gig.status) {
    case "pending_payment":
    case "searching":
      return gig.razorpay_payment_id
        ? { label: "Matching", tone: "bg-[#00AEEF]", href: radar, cta: "Open radar" }
        : { label: "Payment pending", tone: "bg-white", href: radar, cta: "View" };
    case "locked":
      return { label: "In progress", tone: "bg-[#00AEEF]/25", href: workplace, cta: "Open workplace" };
    case "delivered":
      return { label: "Review needed", tone: "bg-[#FFF200]", href: workplace, cta: "Review delivery" };
    case "rated":
      return { label: "Completed", tone: "bg-[#FFF200]/40", href: workplace, cta: "View summary" };
    case "unmatched":
      return { label: "No match yet", tone: "bg-[#EC008C]/15", href: radar, cta: "Search again" };
    case "cancelled":
      return { label: "Cancelled", tone: "bg-[#0A0A0A]/10", href: workplace, cta: "View" };
    default:
      return { label: gig.status, tone: "bg-white", href: workplace, cta: "View" };
  }
}

export default function BuyerHubPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [gigs, setGigs] = useState<BuyerGigRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const loadGigs = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from("gigs")
      .select(
        "id, title, primary_category, base_budget, total_escrow, status, razorpay_payment_id, created_at"
      )
      .eq("poster_id", userId)
      .order("created_at", { ascending: false });
    if (error) console.error("[Buyer] Task load error:", error);
    else setGigs(data as BuyerGigRow[]);
    setLoadFailed(Boolean(error));
  }, [supabase, userId]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`buyer_hub_${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gigs", filter: `poster_id=eq.${userId}` },
        () => void loadGigs()
      )
      .subscribe();
    const initial = setTimeout(loadGigs, 0);
    const poll = setInterval(loadGigs, 15000);
    return () => {
      clearTimeout(initial);
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [loadGigs, supabase, userId]);

  const activeCount =
    gigs?.filter((gig) => ["searching", "locked", "delivered"].includes(gig.status)).length ?? 0;
  const reviewCount = gigs?.filter((gig) => gig.status === "delivered").length ?? 0;

  return (
    <div className="w-full space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-pill bg-[#FFF200] border border-[#0A0A0A] text-[11px] font-bold">
            <Sparkles className="w-3 h-3" />
            Buyer Hub · {user?.fullName.split(" ")[0] || `@${user?.username}`}
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0A0A0A]">
            What do you need a verified human to handle?
          </h1>
          <p className="text-sm text-[#0A0A0A]/70">
            Pick a category to write your brief. You approve the work before the expert is paid.
          </p>
        </div>
        <Link
          href="/buyer/post-job"
          className="btn-tactile inline-flex items-center justify-center gap-2 h-12 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-sm font-bold shadow-[0_2px_0_#0A0A0A] shrink-0 w-fit"
        >
          <Plus className="w-4 h-4" />
          Post a task
        </Link>
      </div>

      <section aria-labelledby="my-tasks" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="my-tasks" className="font-serif text-2xl font-bold">
            My tasks
          </h2>
          {gigs && gigs.length > 0 && (
            <p className="text-xs font-bold">
              {activeCount} active
              {reviewCount > 0 && (
                <span className="ml-2 px-2.5 py-1 rounded-pill border border-[#0A0A0A] bg-[#FFF200]">
                  {reviewCount} to review
                </span>
              )}
            </p>
          )}
        </div>

        {loadFailed && (
          <p role="alert" className="p-4 rounded-input border border-[#EC008C] bg-[#EC008C]/10 text-xs font-semibold text-[#EC008C]">
            We couldn&apos;t load your latest tasks. Trying again shortly.
          </p>
        )}

        {!gigs ? (
          !loadFailed && (
            <p role="status" className="p-8 rounded-panel border-[1.5px] border-[#0A0A0A]/20 text-center text-xs text-[#0A0A0A]/65">
              Loading your tasks...
            </p>
          )
        ) : gigs.length === 0 ? (
          <p className="p-8 rounded-panel border-2 border-dashed border-[#0A0A0A]/25 text-center text-sm text-[#0A0A0A]/70">
            You haven&apos;t posted a task yet. Choose a category below to start.
          </p>
        ) : (
          <ul className="max-h-[440px] overflow-y-auto rounded-panel border-[1.5px] border-[#0A0A0A] bg-white divide-y divide-[#0A0A0A]/12">
            {gigs.map((gig) => {
              const { label, tone, href, cta } = describeGig(gig);
              return (
                <li key={gig.id}>
                  <Link
                    href={href}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-[#FFF200]/15"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{gig.title || "Untitled task"}</p>
                      <p className="text-[11px] text-[#0A0A0A]/65">
                        {gig.primary_category} · {formatShortDate(gig.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <span className="font-mono text-sm font-bold">
                        {formatINR(Number(gig.total_escrow) || 0)}
                      </span>
                      <span className={`px-2.5 py-1 rounded-pill border border-[#0A0A0A] text-[11px] font-bold ${tone}`}>
                        {label}
                      </span>
                      <span className="inline-flex items-center justify-end gap-1 text-xs font-bold sm:w-32">
                        {cta}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="categories" className="space-y-4">
        <h2 id="categories" className="font-serif text-2xl font-bold">
          Start with a category
        </h2>

        <Link
          href="/client/post-job/vibe-debug"
          className="p-6 rounded-panel bg-[#00AEEF]/15 border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] flex flex-col sm:flex-row sm:items-center justify-between gap-5 hover:bg-[#00AEEF]/25"
        >
          <div className="flex items-start gap-4">
            <span className="w-11 h-11 rounded-full border-[1.5px] border-[#0A0A0A] bg-[#FFF200] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <h3 className="font-serif text-xl font-bold">Stuck on AI-generated code?</h3>
              <p className="text-xs text-[#0A0A0A]/75 leading-relaxed max-w-xl">
                Copy our prompt into Cursor, Claude, or v0, paste the reply, and we&apos;ll turn it into a debugging brief.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold shrink-0">
            Start vibe-code triage
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {WORK_AREAS.map((area) => (
            <CategoryCard
              key={area.slug}
              area={area}
              meta={`${SKILLS_BY_CATEGORY[area.label]?.length ?? 0} skills`}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
