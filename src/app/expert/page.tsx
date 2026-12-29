"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Award, IndianRupee, Radar } from "lucide-react";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { useAuth } from "@/components/auth/AuthProvider";
import { RadarPulse } from "@/components/matching/RadarPulse";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { formatINR, formatShortDate, parseRating } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";
import type { ExpertGigRow, ExpertRow } from "@/lib/types";

const OFFER_SECONDS = 60;
const OFFER_POLL_MS = 4000;
const EXPERT_COLUMNS =
  "is_online, is_pan_verified, razorpay_fund_account_id, rating_avg, tasks_completed, tier, capacity, terms_accepted";

interface GigOffer {
  gigId: string;
  title: string;
  category: string;
  budget: number;
  matchScore: number | null;
  rationale: string | null;
  /** Local timestamp when the exclusive offer ends. */
  endsAt: number;
}

const STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  locked: { label: "In progress", tone: "bg-[#00AEEF]/25" },
  delivered: { label: "In review", tone: "bg-[#FFF200]" },
  rated: { label: "Approved", tone: "bg-[#FFF200]/50" },
  cancelled: { label: "Cancelled", tone: "bg-[#EC008C]/15" },
};

/** Falls back to a full window when this device's clock disagrees with the server's. */
function getOfferEnd(expiresAt: unknown): number {
  const now = Date.now();
  const end = typeof expiresAt === "string" ? Date.parse(expiresAt) : NaN;
  const fullWindow = now + OFFER_SECONDS * 1000;
  return end > now && end <= fullWindow ? end : fullWindow;
}

/** Validates the broadcast sent by /api/dispatch on radar_{workerId}. */
function parseBroadcast(payload: unknown): GigOffer | null {
  const data = payload as Record<string, unknown> | null;
  if (typeof data?.gigId !== "string") return null;
  return {
    gigId: data.gigId,
    title: typeof data.title === "string" ? data.title : "New task",
    category: typeof data.category === "string" ? data.category : "",
    budget: Number(data.budget) || 0,
    matchScore: Number(data.matchScore) || null,
    rationale: typeof data.rationale === "string" ? data.rationale : null,
    endsAt: getOfferEnd(data.expiresAt),
  };
}

export default function ExpertDashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);

  const [expert, setExpert] = useState<ExpertRow | null>(null);
  const [gigs, setGigs] = useState<ExpertGigRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<"radar" | "history">("radar");
  const [offer, setOffer] = useState<GigOffer | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [toggling, setToggling] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dismissedOffers = useRef(new Set<string>());

  const isOnline = expert?.is_online === true;
  const kycComplete = expert?.is_pan_verified === true && Boolean(expert.razorpay_fund_account_id);
  const hasCapacity = (expert?.capacity ?? 0) > 0;
  const isListening = isOnline && kycComplete && hasCapacity;

  const loadExpert = useCallback(async () => {
    if (!userId) return;
    const [workerResult, gigsResult] = await Promise.all([
      supabase.rpc("get_my_worker").select(EXPERT_COLUMNS).maybeSingle(),
      supabase
        .from("gigs")
        .select("id, title, primary_category, base_budget, status, created_at, delivered_at")
        .eq("worker_id", userId)
        .order("created_at", { ascending: false }),
    ]);
    if (gigsResult.error) console.error("[Expert] Task load error:", gigsResult.error);
    else setGigs(gigsResult.data as ExpertGigRow[]);

    if (workerResult.error) {
      console.error("[Expert] Profile load error:", workerResult.error);
      setLoadFailed(true);
      return;
    }
    setLoadFailed(false);
    const row = workerResult.data as ExpertRow | null;
    if (!row?.terms_accepted) router.replace("/expert/onboarding");
    else setExpert(row);
  }, [router, supabase, userId]);

  useEffect(() => {
    if (!userId) return;
    const initial = setTimeout(loadExpert, 0);
    const poll = setInterval(loadExpert, 20000);
    const channel = supabase
      .channel(`expert_gigs_${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gigs", filter: `worker_id=eq.${userId}` },
        () => void loadExpert()
      )
      .subscribe();
    return () => {
      clearTimeout(initial);
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [loadExpert, supabase, userId]);

  // Offers arrive by broadcast. Polling covers refreshes and dropped sockets.
  useEffect(() => {
    if (!userId || !isListening) return;
    let isMounted = true;

    const receive = (next: GigOffer | null) => {
      if (!isMounted || !next || dismissedOffers.current.has(next.gigId)) return;
      setNow(Date.now());
      setOffer((current) =>
        // Keep the richer broadcast copy instead of replacing it with the polled row.
        current?.gigId === next.gigId && current.endsAt > Date.now() ? current : next
      );
    };

    const pollOffer = async () => {
      const { data, error } = await supabase
        .from("gigs")
        .select("id, title, primary_category, base_budget, match_score, dispatch_expires_at")
        .eq("candidate_worker_id", userId)
        .eq("status", "searching")
        .gt("dispatch_expires_at", new Date().toISOString())
        .order("dispatch_expires_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) console.error("[Expert] Offer poll error:", error);
      if (!data) return;
      receive({
        gigId: data.id,
        title: data.title || "New task",
        category: data.primary_category || "",
        budget: Number(data.base_budget) || 0,
        matchScore: Number(data.match_score) || null,
        rationale: null,
        endsAt: getOfferEnd(data.dispatch_expires_at),
      });
    };

    const channel = supabase
      .channel(`radar_${userId}`)
      .on("broadcast", { event: "new_gig" }, ({ payload }) => receive(parseBroadcast(payload)))
      .subscribe();
    const initial = setTimeout(pollOffer, 0);
    const poll = setInterval(pollOffer, OFFER_POLL_MS);

    return () => {
      isMounted = false;
      clearTimeout(initial);
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [isListening, supabase, userId]);

  useEffect(() => {
    if (!offer) return;
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, [offer]);

  const offerSecondsLeft = offer ? Math.max(0, Math.ceil((offer.endsAt - now) / 1000)) : 0;
  const liveOffer = isListening && offer && (offerSecondsLeft > 0 || claiming) ? offer : null;

  const handleToggleRadar = async () => {
    if (!userId || (!isOnline && !kycComplete)) return;
    setToggling(true);
    setNotice(null);
    // Reads the row back, because an update blocked by row-level security returns no error.
    const { data, error } = await supabase
      .from("workers")
      .update({ is_online: !isOnline })
      .eq("worker_id", userId)
      .select("is_online")
      .maybeSingle();
    if (error || !data) {
      console.error("[Expert] Radar toggle error:", error);
      setNotice("We couldn't update your radar. Please try again.");
    } else {
      setExpert((prev) => prev && { ...prev, is_online: data.is_online });
    }
    setToggling(false);
  };

  const dismissOffer = (gigId: string) => {
    dismissedOffers.current.add(gigId);
    setOffer(null);
  };

  /** Tells the server too, so the next expert is asked now instead of after the 60 seconds. */
  const handlePass = async (gigId: string) => {
    dismissOffer(gigId);
    try {
      const res = await fetch("/api/dispatch/decline", {
        method: "POST",
        headers: await getAuthHeaders(supabase),
        body: JSON.stringify({ gigId }),
      });
      if (!res.ok) console.error("[Expert] Pass error:", await res.json().catch(() => null));
    } catch (err) {
      // Not urgent: the offer also ends by itself.
      console.error("[Expert] Pass error:", err);
    }
  };

  const handleClaim = async () => {
    if (!liveOffer || !userId) return;
    setClaiming(true);
    setNotice(null);
    try {
      const res = await fetch("/api/claim", {
        method: "POST",
        headers: await getAuthHeaders(supabase),
        body: JSON.stringify({ gigId: liveOffer.gigId, workerId: userId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        router.push(`/workplace/${data.gigId || liveOffer.gigId}`);
        return;
      }
      setNotice(data?.message || "We couldn't claim this task. It may have been taken.");
      dismissOffer(liveOffer.gigId);
      void loadExpert();
    } catch {
      setNotice("Network error. Check your connection and try again.");
    }
    setClaiming(false);
  };

  if (!expert) {
    return loadFailed ? (
      <ErrorCard message="We couldn't load your expert profile. Please refresh the page." />
    ) : (
      <LoadingCard label="Loading your radar..." />
    );
  }

  const rating = parseRating(expert.rating_avg);
  const activeGigs = gigs?.filter((gig) => ["locked", "delivered"].includes(gig.status)) ?? [];
  const approvedGigs = gigs?.filter((gig) => gig.status === "rated") ?? [];
  const sum = (rows: ExpertGigRow[]) =>
    rows.reduce((total, gig) => total + (Number(gig.base_budget) || 0), 0);
  const approvedTotal = sum(approvedGigs);

  const stats = [
    { label: "Approved earnings", value: formatINR(approvedTotal), hint: "Before TDS" },
    { label: "In escrow", value: formatINR(sum(activeGigs)), hint: `${activeGigs.length} active` },
    {
      label: "Average task",
      value: approvedGigs.length ? formatINR(Math.round(approvedTotal / approvedGigs.length)) : "—",
      hint: `${approvedGigs.length} approved`,
    },
  ];

  const missingKyc = [
    !expert.is_pan_verified && "verify your PAN",
    !expert.razorpay_fund_account_id && "link a payout account",
  ].filter(Boolean);

  const radarLabel = isListening
    ? "Scanning live tasks..."
    : !kycComplete
    ? "KYC needed"
    : !isOnline
    ? "Radar offline"
    : "At capacity";
  const radarHint = isListening
    ? "Tasks that match your skills appear here first. You get 60 seconds to accept each one."
    : !kycComplete
    ? "Finish your KYC to start receiving tasks."
    : !isOnline
    ? "Turn your radar online to receive matching tasks."
    : "Deliver your current task to free up your slot for new ones.";

  const tabClass = (tab: typeof activeTab) =>
    `inline-flex items-center gap-2 h-10 px-5 rounded-pill border-[1.5px] text-xs font-bold cursor-pointer transition-colors ${
      activeTab === tab
        ? "bg-[#0A0A0A] border-[#0A0A0A] text-white"
        : "bg-white border-[#0A0A0A]/25 text-[#0A0A0A] hover:border-[#0A0A0A]"
    }`;

  return (
    <div className="w-full space-y-6">
      <div className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-pill bg-[#FFF200] border border-[#0A0A0A] text-[11px] font-bold">
              {expert.tier || "New"} expert
            </span>
            <span className="font-mono text-[#0A0A0A]/70">
              {rating ? `★ ${rating.toFixed(2)}` : "No ratings yet"}
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">
            Hey, {user?.fullName.split(" ")[0] || `@${user?.username}`}
          </h1>
          <p className="text-xs sm:text-sm text-[#0A0A0A]/70">
            Go online to receive tasks that match your skills.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          aria-label="Radar online"
          aria-describedby={kycComplete ? undefined : "kyc-banner"}
          onClick={handleToggleRadar}
          disabled={toggling || (!isOnline && !kycComplete)}
          className={`btn-tactile inline-flex items-center gap-2.5 h-12 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] text-xs font-bold shrink-0 w-fit cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isOnline ? "bg-[#00AEEF]" : "bg-[#0A0A0A]/10"
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full border border-[#0A0A0A] ${
              isListening ? "bg-[#FFF200] animate-pulse" : "bg-white"
            }`}
          />
          {toggling ? "Updating..." : isOnline ? "Radar online" : "Radar offline"}
        </button>
      </div>

      {!kycComplete && (
        <div
          id="kyc-banner"
          className="p-5 rounded-panel border-[1.5px] border-[#0A0A0A] bg-[#FFF200]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <p className="text-sm">
            <strong>You can&apos;t receive tasks yet.</strong> To go online, {missingKyc.join(" and ")}.
          </p>
          <Link
            href="/worker/settings/payouts"
            className="btn-tactile inline-flex items-center h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold shrink-0 w-fit"
          >
            Finish KYC
          </Link>
        </div>
      )}

      {(notice || loadFailed) && (
        <p role="alert" className="p-4 rounded-input border border-[#EC008C] bg-[#EC008C]/10 text-xs font-semibold text-[#EC008C]">
          {notice ?? "We couldn't refresh your profile. Trying again shortly."}
        </p>
      )}

      {/* Offers sit above the tabs: they expire in 60 seconds, so neither tab may hide them. */}
      {liveOffer && (
        <section
          aria-label="New task offer"
          className="p-6 sm:p-8 rounded-panel border-[1.5px] border-[#0A0A0A] bg-[#FFF200] shadow-[0_4px_0_#0A0A0A] space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-white text-[11px] font-bold">
                Exclusive offer{liveOffer.matchScore ? ` · ${Math.round(liveOffer.matchScore)}% match` : ""}
              </span>
              <h2 role="alert" className="font-serif text-2xl sm:text-3xl font-bold break-words">
                {liveOffer.title}
              </h2>
              <p className="text-xs font-semibold">{liveOffer.category}</p>
              {liveOffer.rationale && <p className="text-xs text-[#0A0A0A]/80 max-w-xl">{liveOffer.rationale}</p>}
            </div>
            <p className="font-mono text-3xl font-bold shrink-0">{formatINR(liveOffer.budget)}</p>
          </div>
          <div className="space-y-2">
            <div className="h-2.5 rounded-pill border border-[#0A0A0A] bg-white overflow-hidden">
              <div
                className="h-full bg-[#EC008C] transition-[width] duration-1000 ease-linear"
                style={{ width: `${(offerSecondsLeft / OFFER_SECONDS) * 100}%` }}
              />
            </div>
            <p className="text-xs font-bold">
              <span className="font-mono">{offerSecondsLeft}s</span> left to accept
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleClaim}
              disabled={claiming}
              className="btn-tactile inline-flex items-center gap-2 h-12 px-8 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {claiming ? "Accepting..." : "Accept task"}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handlePass(liveOffer.gigId)}
              disabled={claiming}
              className="h-12 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              Pass
            </button>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0A0A0A] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={activeTab === "radar"} onClick={() => setActiveTab("radar")} className={tabClass("radar")}>
            <Radar className="w-4 h-4" />
            Live radar
          </button>
          <button type="button" aria-pressed={activeTab === "history"} onClick={() => setActiveTab("history")} className={tabClass("history")}>
            <IndianRupee className="w-4 h-4" />
            History
          </button>
        </div>
        <Link
          href="/profile/score"
          className="inline-flex items-center gap-2.5 h-10 px-4 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] hover:bg-[#F5E700] text-xs font-bold"
        >
          <Award className="w-4 h-4 shrink-0" />
          <span className="font-mono">{expert.tasks_completed ?? 0}</span> tasks completed
        </Link>
      </div>

      {activeTab === "radar" ? (
        <div className="space-y-6">
          {activeGigs.length > 0 && (
            <section aria-labelledby="active-tasks" className="space-y-3">
              <h2 id="active-tasks" className="font-serif text-xl font-bold">
                Active tasks
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeGigs.map((gig) => (
                  <Link
                    key={gig.id}
                    href={`/workplace/${gig.id}`}
                    className="p-5 rounded-panel border-[1.5px] border-[#0A0A0A] bg-[#00AEEF]/10 hover:bg-[#00AEEF]/20 flex flex-col gap-4 justify-between"
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-sm break-words">{gig.title || "Untitled task"}</p>
                      <p className="text-[11px] text-[#0A0A0A]/65">{gig.primary_category}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className={`px-2.5 py-1 rounded-pill border border-[#0A0A0A] text-[11px] ${STATUS_LABELS[gig.status].tone}`}>
                        {STATUS_LABELS[gig.status].label}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Open workplace
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {!liveOffer && (
            <div className="w-full p-8 sm:p-14 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] flex flex-col items-center justify-center text-center gap-5">
              <RadarPulse active={isListening} tone={isListening ? "yellow" : "cyan"} label={radarLabel} />
              <p className="text-xs sm:text-sm text-[#0A0A0A]/70 max-w-md leading-relaxed">{radarHint}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {stats.map((stat, idx) => (
              <div
                key={stat.label}
                className={`p-5 rounded-panel border-[1.5px] border-[#0A0A0A] space-y-1 ${
                  idx === 0 ? "bg-[#FFF200] shadow-[0_4px_0_#0A0A0A]" : "bg-white"
                }`}
              >
                <span className="text-xs font-bold text-[#0A0A0A]/75">{stat.label}</span>
                <p className="font-mono text-3xl font-bold">{gigs ? stat.value : "—"}</p>
                <p className="text-[11px] text-[#0A0A0A]/70">{stat.hint}</p>
              </div>
            ))}
          </div>

          <div className="rounded-panel bg-white border-[1.5px] border-[#0A0A0A] overflow-hidden">
            {!gigs || gigs.length === 0 ? (
              <p className="p-10 text-center text-sm text-[#0A0A0A]/65">
                {gigs ? "Tasks you accept will be listed here." : "We couldn't load your tasks. Trying again shortly."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0A0A0A]/5 border-b border-[#0A0A0A]/15">
                    <tr>
                      <th className="px-5 py-3.5 font-bold">Task</th>
                      <th className="px-5 py-3.5 font-bold">Delivered</th>
                      <th className="px-5 py-3.5 font-bold text-right">Amount before TDS</th>
                      <th className="px-5 py-3.5 font-bold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0A0A0A]/10">
                    {gigs.map((gig) => {
                      const status = STATUS_LABELS[gig.status] ?? { label: gig.status, tone: "bg-white" };
                      return (
                        <tr key={gig.id} className="hover:bg-[#FFF200]/10">
                          <td className="px-5 py-4">
                            <Link href={`/workplace/${gig.id}`} className="font-bold underline decoration-[#00AEEF] underline-offset-4">
                              {gig.title || "Untitled task"}
                            </Link>
                            <p className="text-[11px] text-[#0A0A0A]/65 mt-0.5">{gig.primary_category}</p>
                          </td>
                          <td className="px-5 py-4 font-mono whitespace-nowrap">{formatShortDate(gig.delivered_at)}</td>
                          <td className="px-5 py-4 font-mono font-bold text-right">
                            {formatINR(Number(gig.base_budget) || 0)}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <span className={`px-2.5 py-1 rounded-pill border border-[#0A0A0A] text-[11px] font-bold whitespace-nowrap ${status.tone}`}>
                              {status.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
