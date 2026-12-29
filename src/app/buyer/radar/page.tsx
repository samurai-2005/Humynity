"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, RefreshCcw } from "lucide-react";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { useAuth } from "@/components/auth/AuthProvider";
import { getErrorMessage } from "@/components/auth/errors";
import { dispatchGig, verifyPayment } from "@/components/checkout/escrow";
import { recallPayment } from "@/components/checkout/task-draft";
import { RadarPulse } from "@/components/matching/RadarPulse";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDuration, formatINR, toStringList } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";
import type { RadarGigRow } from "@/lib/types";

const POLL_MS = 3000;
const SEARCH_WINDOW_SECONDS = 300;
/** Lets a dispatch that is already running finish before this page starts another one. */
const DISPATCH_GAP_MS = 12000;
const CLAIMED_STATUSES = ["locked", "delivered", "rated"];

function RadarView({ gigId, userId }: { gigId: string; userId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [gig, setGig] = useState<RadarGigRow | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [now, setNow] = useState(() => Date.now());
  const [action, setAction] = useState<"dispatch" | "restart" | "cancel" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const dispatchingRef = useRef(false);
  const [lastDispatchAt, setLastDispatchAt] = useState(() => Date.now());

  const loadGig = useCallback(async () => {
    const { data, error } = await supabase
      .from("gigs")
      .select(
        "id, title, status, worker_id, primary_category, required_skills, base_budget, total_escrow, razorpay_payment_id, candidate_worker_id, dispatch_expires_at, match_score, search_started_at, dispatch_round, created_at"
      )
      .eq(gigId.startsWith("order_") ? "razorpay_order_id" : "id", gigId)
      .eq("poster_id", userId)
      .maybeSingle();
    if (error) {
      console.error("[Radar] Load error:", error);
      // Keep showing the last known state through a brief network problem.
      setLoadState((prev) => (prev === "loading" ? "error" : prev));
      return;
    }
    setGig(data as RadarGigRow | null);
    setLoadState(data ? "ready" : "missing");
  }, [gigId, supabase, userId]);

  useEffect(() => {
    const initial = setTimeout(loadGig, 0);
    const poll = setInterval(loadGig, POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const channel = supabase
      .channel(`buyer_radar_${gigId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "gigs", filter: `poster_id=eq.${userId}` },
        () => void loadGig()
      )
      .subscribe();
    return () => {
      clearTimeout(initial);
      clearInterval(poll);
      clearInterval(clock);
      supabase.removeChannel(channel);
    };
  }, [gigId, loadGig, supabase, userId]);

  const realGigId = gig?.id;
  const claimed = gig ? CLAIMED_STATUSES.includes(gig.status) : false;

  useEffect(() => {
    if (claimed && realGigId) router.replace(`/workplace/${realGigId}`);
  }, [claimed, realGigId, router]);

  const isPendingPayment = gig?.status === "pending_payment";
  // The remembered proof covers the moments between paying and the server confirming it.
  const isPaid = Boolean(gig && (gig.razorpay_payment_id || (isPendingPayment && recallPayment(gig.id))));
  const isSearching = (gig?.status === "searching" || isPendingPayment) && isPaid;
  const offerSecondsLeft = gig?.dispatch_expires_at
    ? Math.max(0, Math.ceil((Date.parse(gig.dispatch_expires_at) - now) / 1000))
    : 0;
  const needsDispatch = isSearching && offerSecondsLeft === 0;
  const canDispatch = needsDispatch && now - lastDispatchAt >= DISPATCH_GAP_MS;

  const runDispatch = useCallback(async () => {
    if (!realGigId || dispatchingRef.current) return;
    dispatchingRef.current = true;
    setAction("dispatch");
    setActionError(null);
    try {
      const proof = isPendingPayment ? recallPayment(realGigId) : null;
      // Verifying also sends the first offer.
      if (proof) await verifyPayment(proof);
      else await dispatchGig(realGigId);
    } catch (err) {
      setActionError(getErrorMessage(err, "We couldn't alert the next expert. Please try again."));
    } finally {
      await loadGig();
      setLastDispatchAt(Date.now());
      dispatchingRef.current = false;
      setAction(null);
    }
  }, [isPendingPayment, loadGig, realGigId]);

  // Nothing on the server moves the search on when an offer lapses, so this page does it.
  useEffect(() => {
    if (!canDispatch) return;
    const timer = setTimeout(runDispatch, 0);
    return () => clearTimeout(timer);
  }, [canDispatch, runDispatch]);

  /** Returns the server's error message, or null on success. */
  const postReview = async (reviewAction: "forfeit" | "reassign"): Promise<string | null> => {
    try {
      const res = await fetch("/api/workspace/review", {
        method: "POST",
        headers: await getAuthHeaders(supabase),
        body: JSON.stringify({ gigId: realGigId, action: reviewAction }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) return data?.error || "That didn't work. Please try again.";
      await loadGig();
      return null;
    } catch {
      return "Network error. Check your connection and try again.";
    }
  };

  // /api/dispatch ignores unmatched gigs, so "reassign" reopens the search and dispatches again.
  const handleRestart = async () => {
    setAction("restart");
    setLastDispatchAt(Date.now());
    setActionError(await postReview("reassign"));
    setAction(null);
  };

  const handleCancel = async () => {
    setAction("cancel");
    const error = await postReview("forfeit");
    setActionError(error);
    setAction(null);
    if (!error) setConfirmingCancel(false);
  };

  if (loadState === "loading") return <LoadingCard label="Loading your task..." />;
  if (loadState === "error") {
    return <ErrorCard message="We couldn't load this task. Please refresh the page." />;
  }
  if (loadState === "missing" || !gig) {
    return (
      <ErrorCard message="We couldn't find this task in your account. Open it again from the Buyer Hub." />
    );
  }

  const searchStart = Date.parse(gig.search_started_at ?? gig.created_at);
  const windowSecondsLeft = Math.max(
    0,
    SEARCH_WINDOW_SECONDS - Math.floor((now - searchStart) / 1000)
  );
  const isUnmatched = gig.status === "unmatched";
  const isCancelled = gig.status === "cancelled";
  const isUnpaid = (gig.status === "searching" || isPendingPayment) && !isPaid;

  const view = claimed
    ? {
        label: "Expert matched",
        title: "We found your expert!",
        body: "Opening your shared workplace...",
      }
    : isCancelled
    ? {
        label: "Task cancelled",
        title: "This task is cancelled",
        body: "Any payment held for it goes back to your original payment method. Banks can take a few days to show it.",
      }
    : isUnmatched
    ? {
        label: "No match yet",
        title: "No expert is free right now",
        body: "Your payment is still on hold. Search again, or cancel the task to release it.",
      }
    : isUnpaid
    ? {
        label: "Payment pending",
        title: "This task hasn't been paid for",
        body: "We only alert experts after payment. If you've just paid, give it a few seconds. Otherwise, cancel this task and post it again.",
      }
    : {
        label: offerSecondsLeft > 0 ? "Waiting for a reply" : "Finding the next expert",
        title: "Finding the best human for your task",
        body:
          offerSecondsLeft > 0
            ? "One expert has an exclusive offer for your task. If they pass, we ask the next best match."
            : "Ranking the experts who are online now against your skills list.",
      };

  const steps = [
    { label: "Payment authorized", done: isPaid },
    { label: "Expert alerted", done: isSearching && offerSecondsLeft > 0 },
    { label: "Expert accepted", done: claimed },
  ];

  return (
    <div className="max-w-3xl w-full mx-auto">
      <div className="p-6 sm:p-10 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] text-center space-y-6">
        <RadarPulse
          active={isSearching}
          tone={isUnmatched || isCancelled ? "magenta" : claimed ? "yellow" : "cyan"}
          label={view.label}
        />

        <div className="space-y-2" aria-live="polite">
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">{view.title}</h1>
          <p className="text-sm text-[#0A0A0A]/70 max-w-lg mx-auto">{view.body}</p>
        </div>

        <div className="p-4 rounded-card border border-[#0A0A0A]/25 text-left space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold break-words">{gig.title}</p>
              <p className="text-[11px] text-[#0A0A0A]/65">{gig.primary_category}</p>
            </div>
            <span className="font-mono text-sm font-bold">{formatINR(Number(gig.total_escrow) || 0)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {toStringList(gig.required_skills).map((skill) => (
              <span key={skill} className="px-2 py-0.5 rounded-pill border border-[#0A0A0A]/25 text-[11px] font-semibold">
                {skill}
              </span>
            ))}
          </div>
        </div>

        {(isSearching || claimed) && (
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            {steps.map((item) => (
              <li
                key={item.label}
                className={`p-3 rounded-input border text-xs font-bold flex items-center gap-2 ${
                  item.done
                    ? "bg-[#FFF200]/40 border-[#0A0A0A]"
                    : "bg-white border-[#0A0A0A]/20 text-[#0A0A0A]/60"
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${item.done ? "" : "text-[#0A0A0A]/30"}`} />
                {item.label}
              </li>
            ))}
          </ol>
        )}

        {isSearching && (
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Search time left", value: formatDuration(windowSecondsLeft) },
              { label: "Current offer", value: offerSecondsLeft > 0 ? `${offerSecondsLeft}s` : "—" },
              {
                label: "Match score",
                value: offerSecondsLeft > 0 && gig.match_score ? `${Math.round(Number(gig.match_score))}%` : "—",
              },
            ].map((stat) => (
              <div key={stat.label} className="p-3 rounded-input border border-[#0A0A0A]/20">
                <dt className="text-[11px] font-bold text-[#0A0A0A]/65">{stat.label}</dt>
                <dd className="font-mono text-xl font-bold">{stat.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {actionError && !confirmingCancel && (
          <p role="alert" className="p-3 rounded-input border border-[#EC008C] bg-[#EC008C]/10 text-xs font-semibold text-[#EC008C]">
            {actionError}
          </p>
        )}

        {!claimed && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {isSearching && (
              <button
                type="button"
                onClick={runDispatch}
                disabled={action !== null || offerSecondsLeft > 0}
                title={offerSecondsLeft > 0 ? "Available when the current offer ends" : undefined}
                className="btn-tactile inline-flex items-center gap-2 h-11 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RefreshCcw className={`w-3.5 h-3.5 ${action === "dispatch" ? "animate-spin" : ""}`} />
                {action === "dispatch" ? "Alerting..." : "Alert next expert"}
              </button>
            )}
            {isUnmatched && (
              <button
                type="button"
                onClick={handleRestart}
                disabled={action !== null}
                className="btn-tactile inline-flex items-center gap-2 h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold shadow-[0_2px_0_#0A0A0A] cursor-pointer disabled:opacity-50"
              >
                <RefreshCcw className={`w-3.5 h-3.5 ${action === "restart" ? "animate-spin" : ""}`} />
                {action === "restart" ? "Restarting..." : "Search again"}
              </button>
            )}
            {isCancelled ? (
              <Link
                href="/buyer"
                className="btn-tactile inline-flex items-center h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold"
              >
                Back to Buyer Hub
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setConfirmingCancel(true);
                }}
                disabled={action !== null}
                className="h-11 px-5 rounded-pill border-[1.5px] border-[#EC008C] bg-white text-xs font-bold text-[#EC008C] cursor-pointer hover:bg-[#EC008C]/10 disabled:opacity-50"
              >
                Cancel task
              </button>
            )}
          </div>
        )}
      </div>

      {confirmingCancel && !claimed && (
        <ConfirmDialog
          title="Cancel this task?"
          description={
            isPaid
              ? "We'll stop the search and release your payment hold."
              : "This removes the unpaid task from matching."
          }
          confirmLabel="Cancel task"
          cancelLabel="Keep it"
          tone="danger"
          busy={action === "cancel"}
          error={actionError}
          onConfirm={handleCancel}
          onCancel={() => {
            setActionError(null);
            setConfirmingCancel(false);
          }}
        />
      )}
    </div>
  );
}

function RadarContent() {
  const { user } = useAuth();
  const gigId = useSearchParams().get("gigId");
  if (!user) return null;
  if (!gigId) {
    return <ErrorCard message="No task was selected. Open a task from the Buyer Hub to see its radar." />;
  }
  return <RadarView key={gigId} gigId={gigId} userId={user.id} />;
}

export default function BuyerRadarPage() {
  return (
    <Suspense fallback={<LoadingCard label="Loading your task..." />}>
      <RadarContent />
    </Suspense>
  );
}
