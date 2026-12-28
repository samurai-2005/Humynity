"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { ParticipantsInfoPanel } from "@/components/workplace/ParticipantsInfoPanel";
import { VideoIntegrationPanel } from "@/components/workplace/VideoIntegrationPanel";
import { WorkplaceChatPanel } from "@/components/workplace/WorkplaceChatPanel";
import { createClient } from "@/lib/supabase/client";

interface Gig {
  id: string;
  title: string;
  description: string;
  primary_category: string;
  required_skills: string[];
  base_budget: number;
  total_escrow: number;
  status: string;
  poster_id: string;
  worker_id: string | null;
  time_limit_hours: number;
  locked_at: string | null;
  delivered_at: string | null;
  preview_file_url: string | null;
  source_file_url: string | null;
  revision_count: number;
}

export default function ClientWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const gigId = params?.gigId as string;
  const supabase = createClient();
  const { user } = useAuth();

  const [gig, setGig] = useState<Gig | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // 1. Initial Load & Route Guard
  useEffect(() => {
    if (!gigId) return;

    let isMounted = true;

    const fetchGig = async () => {
      const { data, error } = await supabase
        .from("gigs")
        .select("*")
        .eq("id", gigId)
        .maybeSingle();

      if (error) {
        console.error("[Client Workspace] Fetch error:", error);
      } else if (isMounted && data) {
        const currentGig = data as Gig;

        // GUARD 1: If still searching for a specialist, redirect to live radar
        if (currentGig.status === "searching") {
          router.replace(`/client/radar?gigId=${currentGig.id}`);
          return;
        }

        setGig(currentGig);
      }
      if (isMounted) setLoading(false);
    };

    fetchGig();

    const channel = supabase
      .channel(`client_gig_sync_${gigId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "gigs",
          filter: `id=eq.${gigId}`,
        },
        (payload) => {
          if (isMounted) {
            const updated = payload.new as Gig;
            if (updated.status === "searching") {
              router.replace(`/client/radar?gigId=${updated.id}`);
              return;
            }
            setGig(updated);
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [gigId, supabase, router]);

  // 2. Countdown Timer (Only ticks if a specialist is actively locked & working)
  const [timeLeft, setTimeLeft] = useState<number>(0);

  useEffect(() => {
    if (!gig?.locked_at || gig.status !== "locked") {
      setTimeLeft(0);
      return;
    }

    const revisionMultiplier = (gig.revision_count || 0) > 0 ? 0.5 : 1.0;
    const effectiveHours = (gig.time_limit_hours || 2) * revisionMultiplier;
    const durationMs = effectiveHours * 60 * 60 * 1000;

    const startTime = new Date(gig.locked_at).getTime();
    const deadline = startTime + durationMs;

    const updateTimer = () => {
      const remainingSecs = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setTimeLeft(remainingSecs);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [gig?.locked_at, gig?.time_limit_hours, gig?.status, gig?.revision_count]);

  const formattedTime = useMemo(() => {
    const hours = Math.floor(timeLeft / 3600);
    const minutes = Math.floor((timeLeft % 3600) / 60);
    const seconds = timeLeft % 60;
    return `${hours.toString().padStart(2, "0")}:${minutes
      .toString()
      .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }, [timeLeft]);

  // 3. Client Action Handler
  const handleClientAction = async (action: "satisfied" | "revision" | "reassign" | "forfeit") => {
    if (!gig) return;

    const prompts: Record<string, string> = {
      satisfied: `Release full escrow of ₹${gig.base_budget} to the specialist?`,
      revision: `Request a revision? The specialist's timer will restart with 50% time (${((gig.time_limit_hours || 2) * 0.5).toFixed(1)} hrs).`,
      reassign: "Remove current specialist and send this task back to the Live Radar dispatch cascade?",
      forfeit: "Cancel this gig entirely and initiate a full escrow refund?",
    };

    if (!window.confirm(prompts[action])) return;

    setActionLoading(true);
    try {
      const res = await fetch("/api/workspace/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gigId: gig.id, action }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Action failed.");
      } else {
        alert(data.message || "Action updated successfully.");
        if (action === "satisfied" || action === "forfeit") {
          router.push("/dashboard");
        } else if (action === "reassign") {
          router.push(`/client/radar?gigId=${gig.id}`);
        }
      }
    } catch (err) {
      console.error("[Client Workspace Review Error]:", err);
      alert("A network error occurred. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center text-[var(--text-secondary)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[var(--border-ink)] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Connecting to Client Workspace...</p>
        </div>
      </div>
    );
  }

  if (!gig) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-xl font-bold mb-2">Gig Not Found</h2>
        <Link
          href="/dashboard"
          className="h-10 px-6 rounded-pill bg-[var(--text-primary)] text-[var(--bg-canvas)] font-medium text-sm flex items-center justify-center"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const isDelivered = gig.status === "delivered";
  const isApproved = gig.status === "rated";
  const isCancelled = ["cancelled", "unmatched", "expired"].includes(gig.status);
  const isWorking = gig.status === "locked";
  const isRevision = isWorking && (gig.revision_count || 0) > 0;
  const showLivePanels = (isWorking || isDelivered) && user?.id === gig.poster_id;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] py-8 px-6 text-[var(--text-primary)]">
      <div className="max-w-6xl mx-auto space-y-6">

        {/* Top Header Card */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-[var(--bg-surface)] p-6 rounded-panel border border-[var(--border-ink)] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2 flex-wrap">
                <h1 className="text-2xl font-bold">{gig.title}</h1>
                <span
                  className={`px-3 py-0.5 rounded-pill text-xs font-bold uppercase tracking-wider ${
                    isDelivered
                      ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border border-[var(--border-ink)]"
                      : isApproved
                      ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border border-[var(--border-ink)]"
                      : isCancelled
                      ? "bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] border border-[var(--brand-pink)]/40"
                      : isRevision
                      ? "bg-[var(--brand-yellow)]/40 text-[var(--text-primary)] border border-[var(--border-ink)]"
                      : isWorking
                      ? "bg-[var(--brand-blue)]/15 text-[var(--text-primary)] border border-[var(--brand-blue)]"
                      : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
                  }`}
                >
                  {isDelivered
                    ? "Deliverables Submitted"
                    : isApproved
                    ? "Completed & Released"
                    : isCancelled
                    ? "Cancelled & Refunded"
                    : isRevision
                    ? `Revision #${gig.revision_count} Active`
                    : isWorking
                    ? "Specialist In Progress"
                    : "Task Status: " + gig.status}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Category:{" "}
                <span className="font-medium text-[var(--text-primary)]">
                  {gig.primary_category}
                </span>{" "}
                • Allocation: {gig.time_limit_hours} Hours
              </p>
            </div>

            <div className="pt-4 mt-2">
              <Link
                href="/dashboard"
                className="text-xs text-[var(--text-secondary)] hover:underline"
              >
                ← Back to Dashboard
              </Link>
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] p-6 rounded-panel border border-[var(--border-ink)] flex flex-col justify-center items-center text-center">
            <span className="text-xs uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              {isDelivered
                ? "Delivery State"
                : isApproved
                ? "Task Completed"
                : isCancelled
                ? "Payment State"
                : "Delivery Window"}
            </span>
            <span
              className={`text-3xl font-mono font-bold ${
                isCancelled
                  ? "text-[var(--brand-pink)]"
                  : isApproved
                  ? "text-[var(--text-primary)]"
                  : isDelivered
                  ? "text-[var(--text-primary)] bg-[var(--brand-yellow)]"
                  : timeLeft < 1800
                  ? "text-[var(--brand-pink)]"
                  : "text-[var(--text-primary)]"
              }`}
            >
              {isDelivered
                ? "Under Review"
                : isApproved
                ? "Closed"
                : isCancelled
                ? "Refunded"
                : formattedTime}
            </span>
          </div>
        </div>

        {/* Workspace Body */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left Column: Requirements & Escrow */}
          <div className="space-y-6">
            <div className="bg-[var(--bg-surface)] p-6 rounded-panel border border-[var(--border-ink)] space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Task Specification
              </h2>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                {gig.description || "No specific instructions provided."}
              </p>

              <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2">
                <span className="block text-xs text-[var(--text-secondary)]">
                  Required Skill Matrix
                </span>
                <div className="flex flex-wrap gap-2">
                  {gig.required_skills?.map((skill) => (
                    <span
                      key={skill}
                      data-interactive="chip"
                      data-accent="yellow"
                      className="hover-chip px-2.5 py-1 bg-[var(--brand-yellow)] border border-[var(--border-ink)] rounded-pill text-xs font-medium text-[var(--text-primary)]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <ParticipantsInfoPanel
              currentRole="client"
              workerId={gig.worker_id}
              budget={gig.base_budget}
              escrowLabel={
                isCancelled ? "100% Refund Released" : isApproved ? "Settled via Escrow" : "Active & Secured"
              }
              previewSubmitted={Boolean(gig.preview_file_url)}
              sourceSubmitted={Boolean(gig.source_file_url)}
            />
          </div>

          {/* Right Column: Review & Decision Center */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-[var(--bg-surface)] p-6 rounded-panel border border-[var(--border-ink)] space-y-6">
              <div className="border-b border-[var(--border-hairline)] pb-4">
                <h2 className="text-lg font-bold">Client Review Center</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Inspect deliverables submitted by the specialist and determine escrow release.
                </p>
              </div>

              {/* State 1: Active In Progress (Worker Assigned & Working) */}
              {isWorking && (
                <div className="p-12 text-center space-y-3 bg-[var(--bg-canvas)] rounded-panel border border-[var(--border-ink)]">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center animate-pulse">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                  </div>
                  <h3 className="text-base font-bold">Specialist Is Actively Working</h3>
                  <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
                    The matched specialist is currently completing your specifications. Once submitted,
                    preview links and escrow decision actions will appear here automatically.
                  </p>
                </div>
              )}

              {/* State 2: Approved / Rated */}
              {isApproved && (
                <div data-celebrate="true" className="p-12 text-center space-y-3 bg-[var(--brand-yellow)]/25 border border-[var(--border-ink)] rounded-panel">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[var(--brand-yellow)] border border-[var(--border-ink)] text-[var(--text-primary)] flex items-center justify-center">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">Task Approved & Escrow Released</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Escrow settlement has been completed. The deliverable has been archived to your account.
                  </p>
                </div>
              )}

              {/* State 3: Cancelled / Unmatched / Expired */}
              {isCancelled && (
                <div className="p-12 text-center space-y-4 bg-[var(--brand-pink)]/5 border border-[var(--brand-pink)]/40 rounded-panel">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[var(--brand-pink)]/15 text-[var(--brand-pink)] flex items-center justify-center">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-[var(--brand-pink)]">Task Cancelled & Refunded</h3>
                    <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                      No specialist claimed this task within the matching window. The escrow authorization has been released and 100% of the funds have been returned to your original payment method.
                    </p>
                  </div>
                  <Link
                    href="/client/post-job"
                    className="inline-flex items-center h-10 px-5 rounded-pill bg-[var(--brand-blue)] text-[#0A0A0A] text-xs font-semibold"
                  >
                    Post a New Task →
                  </Link>
                </div>
              )}

              {/* State 4: Delivered (Review Panel with 4 Action Buttons) */}
              {isDelivered && (
                <div className="space-y-6 animate-in fade-in">
                  <div className="p-5 bg-[var(--bg-canvas)] rounded-panel border border-[var(--border-ink)] space-y-3">
                    <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Incoming Deliverables
                    </span>
                    <div className="flex flex-col gap-2.5">
                      {gig.preview_file_url ? (
                        <a
                          href={gig.preview_file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-blue)] hover:underline flex items-center gap-2 text-sm font-medium"
                        >
                          🔗 Open Watermarked / Preview Deliverable
                        </a>
                      ) : (
                        <span className="text-xs text-[var(--text-secondary)] italic">
                          No preview link provided.
                        </span>
                      )}
                      {gig.source_file_url ? (
                        <a
                          href={gig.source_file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-blue)] hover:underline flex items-center gap-2 text-sm font-medium"
                        >
                          📦 Access Full Deliverable / Git Repository
                        </a>
                      ) : (
                        <span className="text-xs text-[var(--text-secondary)] italic">
                          No source link provided.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Escrow Decision Actions
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleClientAction("satisfied")}
                        disabled={actionLoading}
                        className="btn-tactile h-12 px-4 rounded-pill bg-[var(--brand-blue)] hover:opacity-90 text-[#0A0A0A] border border-[var(--border-ink)] font-medium text-xs disabled:opacity-50"
                      >
                        ✓ Satisfied (Release Escrow)
                      </button>

                      <button
                        type="button"
                        onClick={() => handleClientAction("revision")}
                        disabled={actionLoading}
                        className="btn-tactile h-12 px-4 rounded-pill bg-[var(--brand-yellow)] hover:opacity-90 text-[var(--text-primary)] border border-[var(--border-ink)] font-medium text-xs disabled:opacity-50"
                      >
                        ↺ Request Revision (50% Time)
                      </button>

                      <button
                        type="button"
                        onClick={() => handleClientAction("reassign")}
                        disabled={actionLoading}
                        className="h-12 px-4 rounded-pill border border-[var(--border-ink)] hover:bg-[var(--bg-subtle)] font-medium text-xs transition-colors disabled:opacity-50"
                      >
                        ⇄ Find Another Specialist
                      </button>

                      <button
                        type="button"
                        onClick={() => handleClientAction("forfeit")}
                        disabled={actionLoading}
                        className="btn-tactile h-12 px-4 rounded-pill border border-[var(--brand-pink)] text-[var(--brand-pink)] hover:bg-[var(--brand-pink)]/10 font-medium text-xs transition-colors disabled:opacity-50"
                      >
                        ✕ Forfeit & Cancel Gig
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {showLivePanels && (
              <>
                <VideoIntegrationPanel />
                <WorkplaceChatPanel gigId={gig.id} currentRole="client" />
              </>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}