"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { createClient } from "@/lib/supabase/client";

interface IncomingGig {
  gigId: string;
  category: string;
  budget: number;
  matchScore: number;
}

interface HistoricalGig {
  id: string;
  title: string;
  primary_category: string;
  base_budget: number;
  status: string;
  created_at: string;
  delivered_at: string | null;
}

interface RadarStatus {
  is_online: boolean | null;
  is_pan_verified: boolean | null;
  razorpay_fund_account_id: string | null;
}

export default function WorkerDashboardPage() {
  const router = useRouter();
  const supabase = createClient();

  const [workerId, setWorkerId] = useState<string | null>(null);
  const [activeGig, setActiveGig] = useState<IncomingGig | null>(null);
  const [countdown, setCountdown] = useState(60);
  const [claiming, setClaiming] = useState(false);
  const [history, setHistory] = useState<HistoricalGig[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [radar, setRadar] = useState<RadarStatus | null>(null);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [togglingRadar, setTogglingRadar] = useState(false);

  const isOnline = radar?.is_online === true;
  const kycComplete = radar?.is_pan_verified === true && Boolean(radar.razorpay_fund_account_id);
  const isListening = isOnline && kycComplete;

  const activeGigRef = useRef<IncomingGig | null>(null);
  activeGigRef.current = activeGig;

  // 1. Fetch Gig History for authenticated specialist
  const fetchHistory = useCallback(async (currentId: string) => {
    const { data, error } = await supabase
      .from("gigs")
      .select("id, title, primary_category, base_budget, status, created_at, delivered_at")
      .eq("worker_id", currentId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      setHistory(data as HistoricalGig[]);
    }
    setLoadingHistory(false);
  }, [supabase]);

  // 2. Query DB directly for any active exclusive dispatch (survives refreshes & dropped WS)
  const checkForActiveDispatch = useCallback(async (currentId: string) => {
    if (activeGigRef.current) return;

    const { data: openOffer, error } = await supabase
      .from("gigs")
      .select("id, primary_category, base_budget, match_score, dispatch_expires_at")
      .eq("candidate_worker_id", currentId)
      .eq("status", "searching")
      .gt("dispatch_expires_at", new Date().toISOString())
      .order("dispatch_expires_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && openOffer && openOffer.dispatch_expires_at) {
      const remainingSeconds = Math.max(
        0,
        Math.floor((new Date(openOffer.dispatch_expires_at).getTime() - Date.now()) / 1000)
      );

      if (remainingSeconds > 0) {
        setActiveGig({
          gigId: openOffer.id,
          category: openOffer.primary_category,
          budget: Number(openOffer.base_budget),
          matchScore: openOffer.match_score || 95,
        });
        setCountdown(remainingSeconds);
      }
    }
  }, [supabase]);

  // 3. Initialize Specialist Session
  useEffect(() => {
    async function initWorker() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setWorkerId(user.id);
        fetchHistory(user.id);

        const { data, error } = await supabase
          .from("workers")
          .select("is_online, is_pan_verified, razorpay_fund_account_id")
          .eq("worker_id", user.id)
          .maybeSingle();

        if (error || !data) {
          console.error("[Worker Dashboard] Radar status error:", error);
          setRadarError("We couldn't load your radar status. Please refresh the page.");
        } else {
          setRadar(data as RadarStatus);
        }
      }
    }

    initWorker();
  }, [supabase, fetchHistory]);

  const handleToggleRadar = async () => {
    if (!workerId || !radar || (!isOnline && !kycComplete)) return;
    setTogglingRadar(true);
    setRadarError(null);

    // Reads the row back, because an update blocked by row-level security returns no error.
    const { data, error } = await supabase
      .from("workers")
      .update({ is_online: !isOnline })
      .eq("worker_id", workerId)
      .select("is_online, is_pan_verified, razorpay_fund_account_id")
      .maybeSingle();

    if (error || !data) {
      console.error("[Worker Dashboard] Radar toggle error:", error);
      setRadarError("We couldn't update your radar. Please try again.");
    } else {
      setRadar(data as RadarStatus);
    }
    setTogglingRadar(false);
  };

  // 4. Realtime Broadcast & Postgres Table Listener (only while online with KYC complete)
  useEffect(() => {
    if (!workerId || !isListening) return;

    // Pick up an offer that was already open before this page started listening
    checkForActiveDispatch(workerId);

    // A. Listen for instant WebSocket broadcasts
    const broadcastChannel = supabase
      .channel(`radar_${workerId}`)
      .on("broadcast", { event: "new_gig" }, (payload) => {
        console.log("[Worker Dashboard] Received real-time dispatch:", payload.payload);
        setActiveGig(payload.payload as IncomingGig);
        setCountdown(60);
      })
      .subscribe();

    // B. Fallback polling every 4 seconds while idle to catch any missed dispatch
    const pollInterval = setInterval(() => {
      checkForActiveDispatch(workerId);
    }, 4000);

    return () => {
      supabase.removeChannel(broadcastChannel);
      clearInterval(pollInterval);
    };
  }, [workerId, isListening, supabase, checkForActiveDispatch]);

  // 5. Countdown timer for incoming match
  useEffect(() => {
    if (!activeGig) return;

    if (countdown <= 0) {
      setActiveGig(null);
      return;
    }

    const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [activeGig, countdown]);

  const handleClaim = async () => {
    if (!activeGig || !workerId) return;
    setClaiming(true);

    try {
      const res = await fetch("/api/claim", {
        method: "POST",
        headers: await getAuthHeaders(supabase),
        body: JSON.stringify({
          gigId: activeGig.gigId,
          workerId: workerId,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        router.push(`/workspace/${data.gigId || activeGig.gigId}`);
      } else {
        alert(data.message || "Failed to claim gig");
        setActiveGig(null);
      }
    } catch (err) {
      console.error("Claim Error:", err);
      alert("Error claiming gig.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] py-10 px-6 text-[var(--text-primary)]">
      <div className="max-w-5xl mx-auto space-y-10">

        {/* TOP SECTION: LIVE GIG RADAR */}
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-end gap-4 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Live Gig Radar</h1>
              <p className="text-[var(--text-secondary)] text-xs mt-1">
                Tasks matching your skill matrix appear here in real time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/worker/settings/payouts"
                className="h-9 px-4 rounded-pill border border-[var(--border-ink)] text-xs font-semibold hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 transition-colors"
              >
                🏦 Payout KYC Settings
              </Link>
              {radar && (
                <>
                  <span
                    role="status"
                    className={`flex items-center gap-2 px-3 py-1 border border-[var(--border-ink)] text-[var(--text-primary)] rounded-pill text-xs font-semibold ${
                      isListening ? "bg-[var(--brand-yellow)]" : "bg-[var(--bg-surface)]"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isListening ? "bg-[var(--brand-pink)] animate-pulse" : "bg-[var(--text-secondary)]"
                      }`}
                    />
                    {isListening ? "LISTENING" : isOnline ? "PAUSED" : "OFFLINE"}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOnline}
                    aria-label="Online radar"
                    aria-describedby={kycComplete ? undefined : "radar-kyc-banner"}
                    onClick={handleToggleRadar}
                    disabled={togglingRadar || (!isOnline && !kycComplete)}
                    className={`relative w-12 h-7 shrink-0 rounded-full border-[1.5px] border-[var(--border-ink)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isOnline ? "bg-[var(--brand-blue)]" : "bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span
                      className={`absolute top-1/2 left-1 w-4 h-4 -translate-y-1/2 rounded-full bg-[var(--text-primary)] transition-transform ${
                        isOnline ? "translate-x-5" : ""
                      }`}
                    />
                  </button>
                </>
              )}
            </div>
          </div>

          {radarError && (
            <p role="alert" className="p-4 rounded-input bg-[var(--brand-pink)]/10 text-xs font-semibold text-[var(--brand-pink)]">
              {radarError}
            </p>
          )}

          {radar && !kycComplete && (
            <div
              id="radar-kyc-banner"
              className="p-4 bg-[var(--brand-yellow)]/25 border border-[var(--border-ink)] rounded-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <p>
                <strong>{isOnline ? "Your radar is paused." : "Your radar is offline."}</strong>{" "}
                {radar.is_pan_verified
                  ? "Link a payout account to receive tasks."
                  : radar.razorpay_fund_account_id
                  ? "Verify your PAN to receive tasks."
                  : "Verify your PAN and link a payout account to receive tasks."}
              </p>
              <Link
                href="/worker/settings/payouts"
                className="h-9 px-4 rounded-pill bg-[var(--brand-blue)] border border-[var(--border-ink)] text-[#0A0A0A] font-semibold inline-flex items-center justify-center shrink-0"
              >
                Complete Payout KYC →
              </Link>
            </div>
          )}

          {activeGig ? (
            <div data-interactive="card" data-reveal="true" className="card-elevate p-8 bg-[var(--bg-surface)] rounded-panel border-2 border-[var(--brand-blue)] shadow-xl space-y-6 animate-in zoom-in-95">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-xs font-bold text-[var(--brand-blue)] uppercase tracking-wider">
                    NEW EXCLUSIVE MATCH ({activeGig.matchScore}% FIT)
                  </span>
                  <h2 className="text-2xl font-bold mt-1">{activeGig.category} Task</h2>
                </div>
                <span className="text-3xl font-mono font-bold">₹{activeGig.budget}</span>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-hairline)]">
                <button
                  onClick={handleClaim}
                  disabled={claiming}
                  className="btn-tactile h-12 px-8 rounded-pill bg-[var(--brand-blue)] hover:opacity-90 text-[#0A0A0A] font-semibold text-sm disabled:opacity-50"
                >
                  {claiming ? "Claiming..." : "Accept Gig"}
                </button>
                <div className="w-12 h-12 rounded-full border-2 border-[var(--brand-pink)] flex items-center justify-center font-mono font-bold text-[var(--brand-pink)]">
                  {countdown}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-16 border-2 border-dashed border-[var(--border-hairline)] rounded-panel text-center text-[var(--text-secondary)] text-sm">
              {isListening
                ? "Waiting for incoming tasks matching your skill matrix..."
                : !radar
                ? radarError
                  ? "Radar status unavailable."
                  : "Checking your radar status..."
                : kycComplete
                ? "Your radar is off. Turn it on to receive matching tasks."
                : "Complete your payout KYC to start receiving tasks."}
            </div>
          )}
        </div>

        {/* BOTTOM SECTION: SPECIALIST EARNINGS LEDGER */}
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold">Task History & Earnings Ledger</h2>
            <button
              onClick={() => workerId && fetchHistory(workerId)}
              className="text-xs text-[var(--text-secondary)] hover:underline"
            >
              Refresh Table
            </button>
          </div>

          {loadingHistory ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
              Loading ledger...
            </div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center bg-[var(--bg-surface)] border border-[var(--border-ink)] rounded-panel text-xs text-[var(--text-secondary)]">
              No completed gigs recorded yet. Accept your first task from the radar above!
            </div>
          ) : (
            <div className="overflow-x-auto bg-[var(--bg-surface)] border border-[var(--border-ink)] rounded-panel">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-canvas)] text-[var(--text-secondary)] uppercase tracking-wider font-semibold border-b border-[var(--border-hairline)]">
                  <tr>
                    <th className="p-4">Date</th>
                    <th className="p-4">Gig Title</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Reward</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-[var(--bg-subtle)] transition-colors">
                      <td className="p-4 text-[var(--text-secondary)]">
                        {new Date(item.created_at).toLocaleDateString()}
                      </td>
                      <td className="p-4 font-semibold">{item.title}</td>
                      <td className="p-4 text-[var(--text-secondary)]">{item.primary_category}</td>
                      <td className="p-4 font-mono font-bold">₹{item.base_budget}</td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-1 rounded-pill text-[10px] font-bold uppercase ${
                            item.status === "rated"
                              ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border border-[var(--border-ink)]"
                              : item.status === "delivered"
                              ? "bg-[var(--brand-blue)]/15 text-[var(--text-primary)] border border-[var(--brand-blue)]"
                              : item.status === "cancelled"
                              ? "bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] border border-[var(--brand-pink)]/40"
                              : "bg-[var(--brand-yellow)]/40 text-[var(--text-primary)] border border-[var(--border-ink)]"
                          }`}
                        >
                          {item.status === "rated" ? "Approved" : item.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <Link
                          href={`/workspace/${item.id}`}
                          className="font-medium text-[var(--brand-blue)] hover:underline"
                        >
                          Open Room →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}