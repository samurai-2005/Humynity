"use client";

import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const SEARCH_STATUS_MESSAGES = [
  "Searching for verified specialists in your domain...",
  "Reviewing specialist availability and workload...",
  "Selecting the best match for your task...",
  "Sending priority task invitation to specialist...",
];

function RadarContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const gigId = searchParams.get("gigId");
  const supabase = createClient();

  const [totalTimeLeft, setTotalTimeLeft] = useState(300); // 5-minute search window
  const [statusMessageIndex, setStatusMessageIndex] = useState(0);
  const [isExhausted, setIsExhausted] = useState(false);
  const [matchedWorker, setMatchedWorker] = useState(false);
  const [resolvedUuid, setResolvedUuid] = useState<string | null>(null);

  // In-app Modal & Action States
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const isOrderId = typeof gigId === "string" && gigId.startsWith("order_");
  const lastCandidateExpiryRef = useRef<string | null>(null);
  const isAdvancingRef = useRef(false);

  const handleMatchedTransition = useCallback(
    (realUuid: string) => {
      setMatchedWorker(true);
      setTimeout(() => {
        router.push(`/client/workspace/${realUuid}`);
      }, 900);
    },
    [router]
  );

  // Advance to next specialist when current 60s window expires
  const advanceToNextWorker = useCallback(async (targetGigId: string) => {
    if (isAdvancingRef.current) return;
    isAdvancingRef.current = true;
    try {
      const res = await fetch("/api/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gigId: targetGigId }),
      });
      const data = await res.json();
      if (data.status === "unmatched") {
        setIsExhausted(true);
      }
    } catch (e) {
      console.error("[Radar] Failed to trigger next dispatch:", e);
    } finally {
      setTimeout(() => {
        isAdvancingRef.current = false;
      }, 1500);
    }
  }, []);

  // Cycle status messages gently while client waits
  useEffect(() => {
    if (matchedWorker || isExhausted) return;
    const interval = setInterval(() => {
      setStatusMessageIndex((prev) => (prev + 1) % SEARCH_STATUS_MESSAGES.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [matchedWorker, isExhausted]);

  // Realtime & Polling Loop
  useEffect(() => {
    if (!gigId) return;

    let isMounted = true;

    const isClaimed = (status?: string, workerId?: string | null) => {
      return (
        workerId != null ||
        status === "locked" ||
        status === "in_progress" ||
        status === "delivered" ||
        status === "rated"
      );
    };

    const processGigState = (gig: any) => {
      if (!isMounted || !gig) return;

      setResolvedUuid(gig.id);

      // 1. Worker Claimed
      if (isClaimed(gig.status, gig.worker_id)) {
        handleMatchedTransition(gig.id);
        return;
      }

      // 2. Unmatched / Cancelled / Expired
      if (gig.status === "cancelled" || gig.status === "unmatched") {
        setIsExhausted(true);
        return;
      }

      // 3. Sync remaining countdown timer
      if (gig.created_at) {
        const elapsed = Math.floor((Date.now() - new Date(gig.created_at).getTime()) / 1000);
        const remaining = Math.max(0, 300 - elapsed);
        setTotalTimeLeft(remaining);
      }

      // 4. Check if current candidate's strict 60s offer expired
      if (gig.status === "searching" && gig.dispatch_expires_at) {
        const expiresAtMs = new Date(gig.dispatch_expires_at).getTime();
        const nowMs = Date.now();

        if (nowMs >= expiresAtMs && lastCandidateExpiryRef.current !== gig.dispatch_expires_at) {
          lastCandidateExpiryRef.current = gig.dispatch_expires_at;
          advanceToNextWorker(gig.id);
        }
      }
    };

   // Safe Polling Query (with automatic column fallback)
    const fetchCurrentGig = async () => {
      let query: any = supabase
        .from("gigs")
        .select("id, status, worker_id, created_at, dispatch_expires_at");

      if (isOrderId) {
        query = query.eq("razorpay_order_id", gigId);
      } else {
        query = query.eq("id", gigId);
      }

      const { data: gig, error: pollErr } = await query.maybeSingle();

      if (pollErr) {
        // Fallback to core columns if dispatch_expires_at isn't cached yet
        let fallbackQuery: any = supabase
          .from("gigs")
          .select("id, status, worker_id, created_at");

        if (isOrderId) {
          fallbackQuery = fallbackQuery.eq("razorpay_order_id", gigId);
        } else {
          fallbackQuery = fallbackQuery.eq("id", gigId);
        }

        const { data: fallbackGig } = await fallbackQuery.maybeSingle();
        if (fallbackGig) processGigState(fallbackGig);
        return;
      }

      if (gig) processGigState(gig);
    };

    // Run immediate check on mount
    fetchCurrentGig();

    // Poll every 2 seconds
    const pollInterval = setInterval(fetchCurrentGig, 2000);

    // Realtime Postgres Changes Listener
    const channelFilter = isOrderId ? `razorpay_order_id=eq.${gigId}` : `id=eq.${gigId}`;
    const channel = supabase
      .channel(`gig_tracker_${gigId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "gigs",
          filter: channelFilter,
        },
        (payload) => {
          processGigState(payload.new);
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [gigId, isOrderId, handleMatchedTransition, advanceToNextWorker, supabase]);

  // Countdown timer ticker
  useEffect(() => {
    if (totalTimeLeft <= 0) {
      setIsExhausted(true);
      return;
    }

    const timer = setInterval(() => {
      setTotalTimeLeft((prev) => {
        if (prev <= 1) {
          setIsExhausted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [totalTimeLeft]);

  // In-app cancellation handler
  const handleConfirmCancel = async () => {
    const targetId = resolvedUuid || gigId;
    if (!targetId) return;

    setCancelling(true);
    setCancelError(null);

    try {
      const res = await fetch("/api/workspace/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gigId: targetId, action: "forfeit" }),
      });

      const data = await res.json();
      if (res.ok) {
        setShowCancelModal(false);
        setIsExhausted(true);
      } else {
        setCancelError(data.error || "Failed to cancel task. Please try again.");
      }
    } catch (err) {
      console.error("[Cancel Task Error]:", err);
      setCancelError("Network error. Please check your connection.");
    } finally {
      setCancelling(false);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (!gigId) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6 text-[var(--text-primary)]">
        <p className="text-sm text-[var(--text-secondary)]">No task ID found in session.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6 text-[var(--text-primary)] relative">
      <div data-interactive="card" className="card-elevate w-full max-w-md bg-[var(--bg-surface)] rounded-panel p-8 shadow-xl shadow-black/[0.04] border border-[var(--border-hairline)] text-center relative z-10">

        {/* STATE 1: SPECIALISTS AT CAPACITY / UNMATCHED / REFUNDED */}
        {isExhausted ? (
          <div data-celebrate="true" className="space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 mx-auto bg-[var(--brand-yellow)] border border-[var(--border-ink)] text-[var(--text-primary)] flex items-center justify-center rounded-full">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>

            <div>
              <h2 className="text-2xl font-bold tracking-tight">Specialists Currently Busy</h2>
              <p className="text-[var(--text-secondary)] text-sm mt-2 leading-relaxed">
                No verified specialists with this specific skillset are available right now.
              </p>
            </div>

            <div className="p-4 bg-[var(--bg-canvas)] rounded-input border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] leading-relaxed text-left">
              <p className="font-semibold text-[var(--text-primary)] mb-1">
                ✓ 100% Refund Initiated
              </p>
              Your payment authorization has been released. The full amount is returning to your original payment method.
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="w-full h-12 bg-[var(--text-primary)] text-[var(--bg-surface)] rounded-pill font-medium text-sm transition-transform active:scale-95"
            >
              Return to Home
            </button>
          </div>

        /* STATE 2: SPECIALIST MATCHED */
        ) : matchedWorker ? (
          <div data-celebrate="true" className="space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-20 h-20 mx-auto bg-[var(--brand-yellow)] border border-[var(--border-ink)] text-[var(--text-primary)] flex items-center justify-center rounded-full">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight mb-2">Specialist Assigned!</h2>
              <p className="text-[var(--text-secondary)] text-sm leading-relaxed">
                A verified domain expert accepted your task. Opening your private workspace room...
              </p>
            </div>
            <div className="w-8 h-8 border-2 border-[var(--brand-blue)] border-t-transparent rounded-full animate-spin mx-auto" />
          </div>

        /* STATE 3: ACTIVE SEARCH RADAR */
        ) : (
          <div className="space-y-8 animate-in fade-in duration-200">
            <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
              <span className="animate-radar-ring absolute inset-0 rounded-full bg-[var(--brand-blue)]/25" />
              <div className="relative w-20 h-20 bg-[var(--brand-blue)] border border-[var(--border-ink)] rounded-full flex items-center justify-center shadow-lg shadow-[var(--brand-blue)]/30">
                <svg className="w-9 h-9 text-[#0A0A0A] animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold tracking-tight mb-2">Finding Your Specialist</h2>
              <p className="text-[var(--text-secondary)] text-sm min-h-[40px] flex items-center justify-center transition-all duration-300">
                {SEARCH_STATUS_MESSAGES[statusMessageIndex]}
              </p>
            </div>

            <div className="bg-[var(--bg-canvas)] p-4 rounded-input border border-[var(--border-hairline)] space-y-3 text-sm text-left">
              <div className="flex justify-between items-center">
                <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  Matching Window
                </span>
                <span className="font-mono tabular-nums font-bold text-[var(--brand-pink)]">
                  {formatTime(totalTimeLeft)}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Specialists receive exclusive windows to claim tasks based on expertise fit.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              className="w-full h-12 border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--brand-pink)] hover:border-[var(--brand-pink)] rounded-pill font-medium text-sm transition-colors"
            >
              Cancel Task & Release Payment
            </button>
          </div>
        )}
      </div>

      {/* CANCEL CONFIRMATION MODAL */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--text-primary)]/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-panel p-6 shadow-2xl text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center mx-auto">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>

            <div>
              <h3 className="text-lg font-bold">Cancel This Task?</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                Cancelling will halt the search and immediately release the payment hold back to your account.
              </p>
            </div>

            {cancelError && (
              <p className="text-xs text-[var(--brand-pink)] bg-[var(--brand-pink)]/10 p-2 rounded-input">
                {cancelError}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="flex-1 h-11 border border-[var(--border-hairline)] rounded-pill text-xs font-semibold hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-50"
              >
                Keep Searching
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="flex-1 h-11 bg-[var(--brand-pink)] hover:opacity-90 text-[var(--bg-surface)] rounded-pill text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {cancelling ? "Releasing..." : "Yes, Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClientRadarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
          Connecting to matching engine...
        </div>
      }
    >
      <RadarContent />
    </Suspense>
  );
}