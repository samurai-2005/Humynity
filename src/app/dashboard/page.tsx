"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface ClientGig {
  id: string;
  title: string;
  primary_category: string;
  base_budget: number;
  total_escrow: number;
  status: string;
  worker_id: string | null;
  created_at: string;
  delivered_at: string | null;
  revision_count: number;
}

export default function UnifiedDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [routingWorker, setRoutingWorker] = useState(false);
  const [clientGigs, setClientGigs] = useState<ClientGig[]>([]);
  const [loadingGigs, setLoadingGigs] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [username, setUsername] = useState<string>("User");

  // 1. Fetch Client's Posted Gigs
  const fetchClientGigs = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from("gigs")
      .select(
        "id, title, primary_category, base_budget, total_escrow, status, worker_id, created_at, delivered_at, revision_count"
      )
      .eq("poster_id", userId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      setClientGigs(data as ClientGig[]);
    }
    setLoadingGigs(false);
  }, [supabase]);

  useEffect(() => {
    async function initUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      setCurrentUserId(user.id);

      // Fetch Profile Username
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .maybeSingle();

      const resolvedName =
        profile?.username ||
        user.user_metadata?.username ||
        (user.email ? user.email.split("@")[0] : "User");

      setUsername(resolvedName);
      fetchClientGigs(user.id);
    }
    initUser();
  }, [supabase, router, fetchClientGigs]);

  // 2. Realtime subscription for gig status updates
  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel(`client_dashboard_${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "gigs",
          filter: `poster_id=eq.${currentUserId}`,
        },
        () => {
          fetchClientGigs(currentUserId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, supabase, fetchClientGigs]);

  const handleWorkerRouting = async () => {
    setRoutingWorker(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: worker } = await supabase
        .from("workers")
        .select("worker_id, terms_accepted")
        .eq("worker_id", user.id)
        .maybeSingle();

      if (worker?.terms_accepted) {
        router.push("/worker/dashboard");
      } else {
        router.push("/worker/onboarding");
      }
    } catch (err) {
      console.error("Routing error:", err);
      router.push("/worker/onboarding");
    } finally {
      setRoutingWorker(false);
    }
  };

  const pendingReviewCount = clientGigs.filter((g) => g.status === "delivered").length;
  const activeCount = clientGigs.filter((g) =>
    ["searching", "locked", "delivered"].includes(g.status)
  ).length;
  const completedCount = clientGigs.filter((g) => g.status === "rated").length;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] py-8 px-4 sm:px-6 text-[var(--text-primary)]">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* WELCOME HEADER & QUICK SUMMARY */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[var(--border-hairline)]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em]">
              Welcome back, <span className="text-[var(--brand-blue)]">@{username}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
              Manage your tasks, review specialist deliverables, and monitor live progress.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div data-interactive="chip" className="hover-chip px-3 py-1.5 rounded-pill bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[var(--brand-blue)] animate-pulse" />
              <span className="text-[var(--text-secondary)] font-medium">Active:</span>
              <span className="font-bold font-mono tabular-nums">{activeCount}</span>
            </div>
            <div data-interactive="chip" data-accent="yellow" className="hover-chip px-3 py-1.5 rounded-pill bg-[var(--brand-yellow)] border border-[var(--border-ink)] text-xs flex items-center gap-1.5 shadow-sm">
              <span className="text-[var(--text-primary)] font-medium">Completed:</span>
              <span className="font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {completedCount}
              </span>
            </div>
          </div>
        </div>

        {/* ACTION REQUIRED: PENDING DELIVERABLES BANNER */}
        {pendingReviewCount > 0 && (
          <div className="p-4 sm:p-5 bg-[var(--brand-yellow-soft)] border-2 border-[var(--brand-yellow)] rounded-panel flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[var(--brand-yellow)] text-[var(--text-primary)] flex items-center justify-center text-lg flex-shrink-0">
                🔔
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  {pendingReviewCount} Deliverable{pendingReviewCount > 1 ? "s" : ""} Ready for Your Review
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Specialists have submitted work. Review the preview files to approve release or request changes.
                </p>
              </div>
            </div>
            <a
              href="#task-history"
              className="h-9 px-4 rounded-pill bg-[var(--brand-yellow)] hover:opacity-90 text-[var(--text-primary)] border border-[var(--border-ink)] font-bold text-xs flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 shadow-sm"
            >
              Review Deliverables ↓
            </a>
          </div>
        )}

        {/* PRIMARY ACTION CARDS */}
        <div className="grid md:grid-cols-3 gap-6">
          
          {/* POST TASK HERO CARD */}
          <div data-interactive="card" data-reveal="true" className="card-elevate md:col-span-2 p-6 sm:p-8 bg-[var(--bg-surface)] rounded-panel border border-[var(--border-hairline)] shadow-sm flex flex-col justify-between relative overflow-hidden group">
            <div className="space-y-3 relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-pill bg-[var(--brand-blue-soft)] text-[var(--text-primary)] text-xs font-semibold">
                ✨ Task Delegation
              </div>
              <h2 className="text-2xl font-bold tracking-[-0.02em]">Need something done?</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-lg">
                Choose a domain or popular template, set your budget, and match with an available specialist in minutes. Payment stays protected until you approve.
              </p>
            </div>

            <div className="mt-6 pt-4 flex flex-wrap items-center gap-3 relative z-10">
              <button
                onClick={() => router.push("/client/post-job")}
                data-interactive="button"
                className="btn-tactile h-11 px-6 rounded-pill bg-[var(--brand-blue)] hover:opacity-90 text-[#0A0A0A] font-semibold text-xs shadow-sm shadow-[var(--brand-blue)]/25"
              >
                + Post a New Task
              </button>
              <span className="text-xs text-[var(--text-secondary)]">
                Starting from ₹500 with 100% Escrow Protection
              </span>
            </div>
          </div>

          {/* SPECIALIST MODE CARD */}
          <div data-interactive="card" data-accent="yellow" data-reveal="true" className="card-elevate p-6 sm:p-8 bg-[var(--bg-surface)] rounded-panel border border-[var(--border-hairline)] shadow-sm flex flex-col justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-pill bg-[var(--brand-yellow-soft)] border border-[var(--brand-yellow)] text-[var(--text-primary)] text-xs font-semibold">
                💼 Specialist Mode
              </div>
              <h3 className="text-lg font-bold">Earn by Delivering Tasks</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Receive live task invitations matched to your skill tier. Claim tasks, submit deliverables, and get paid directly.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-hairline)]">
              <button
                onClick={handleWorkerRouting}
                disabled={routingWorker}
                data-interactive="button"
                className="btn-tactile w-full h-11 px-4 rounded-pill border border-[var(--border-hairline)] hover:border-[var(--brand-blue)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {routingWorker ? "Verifying..." : "Open Specialist Radar →"}
              </button>
            </div>
          </div>

        </div>

        {/* TASK HISTORY & DELIVERIES TABLE */}
        <div id="task-history" className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 pb-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-[-0.02em]">My Tasks & Deliveries</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Track active progress, review submitted deliverables, and access task workspaces.
              </p>
            </div>
            <button
              onClick={() => currentUserId && fetchClientGigs(currentUserId)}
              className="text-xs text-[var(--brand-blue)] hover:underline self-start sm:self-auto font-medium"
            >
              🔄 Refresh List
            </button>
          </div>

          {loadingGigs ? (
            <div className="p-12 text-center text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] rounded-panel border border-[var(--border-hairline)] shadow-sm">
              Loading your tasks...
            </div>
          ) : clientGigs.length === 0 ? (
            <div className="p-12 text-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-panel shadow-sm space-y-4">
              <div className="w-12 h-12 rounded-full bg-[var(--brand-blue-soft)] text-[var(--brand-blue)] mx-auto flex items-center justify-center text-xl">
                📂
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold">No tasks created yet</h3>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
                  When you post a task, you can track specialist progress and review deliverables right here.
                </p>
              </div>
              <Link
                href="/client/post-job"
                data-interactive="button"
                className="btn-tactile inline-flex items-center h-10 px-5 rounded-pill bg-[var(--brand-blue)] hover:opacity-90 text-[#0A0A0A] text-xs font-semibold shadow-sm"
              >
                Post Your First Task →
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-panel shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-canvas)] text-[var(--text-secondary)] uppercase tracking-wider font-semibold border-b border-[var(--border-hairline)]">
                  <tr>
                    <th className="p-4">Date</th>
                    <th className="p-4">Task Title</th>
                    <th className="p-4">Domain</th>
                    <th className="p-4">Amount</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {clientGigs.map((item) => {
                    const isDelivered = item.status === "delivered";
                    const isSearching = item.status === "searching";
                    const isLocked = item.status === "locked";
                    const isRated = item.status === "rated";
                    // Catch both cancelled and unmatched/expired tasks
                    const isCancelled = ["cancelled", "unmatched", "expired"].includes(item.status);

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${
                          isDelivered
                            ? "bg-[var(--brand-yellow-soft)]/60 hover:bg-[var(--brand-yellow-soft)]"
                            : "hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        <td className="p-4 text-[var(--text-secondary)] font-mono tabular-nums">
                          {new Date(item.created_at).toLocaleDateString()}
                        </td>
                        <td className="p-4 font-semibold text-[var(--text-primary)] max-w-xs truncate">
                          {item.title}
                        </td>
                        <td className="p-4 text-[var(--text-secondary)]">
                          {item.primary_category}
                        </td>
                        <td className="p-4 font-mono tabular-nums font-bold">
                          ₹{item.base_budget}
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-pill text-[10px] font-bold uppercase tracking-wider ${
                              isDelivered
                                ? "bg-[var(--brand-yellow)] text-[var(--text-primary)] border border-[var(--border-ink)] animate-pulse"
                                : isRated
                                ? "bg-[var(--brand-yellow-soft)] text-[var(--text-primary)] border border-[var(--brand-yellow)]"
                                : isLocked
                                ? "bg-[var(--brand-blue-soft)] text-[var(--text-primary)] border border-[var(--brand-blue)]/40"
                                : isCancelled
                                ? "bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] border border-[var(--brand-pink)]/30"
                                : isSearching
                                ? "bg-[var(--brand-blue)] text-[#0A0A0A] animate-pulse"
                                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
                            }`}
                          >
                            {isDelivered
                              ? "Review Needed"
                              : isRated
                              ? "Completed"
                              : isLocked
                              ? "In Progress"
                              : isCancelled
                              ? "Cancelled / Refunded"
                              : isSearching
                              ? "Matching Specialist"
                              : item.status}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          {isDelivered ? (
                            <Link
                              href={`/client/workspace/${item.id}`}
                              className="inline-block h-8 px-4 rounded-pill bg-[var(--brand-yellow)] hover:opacity-90 text-[var(--text-primary)] border border-[var(--border-ink)] font-bold text-xs leading-8 transition-transform active:scale-95 shadow-sm"
                            >
                              Review Delivery →
                            </Link>
                          ) : isLocked ? (
                            <Link
                              href={`/client/workspace/${item.id}`}
                              className="text-[var(--brand-blue)] hover:underline font-semibold"
                            >
                              Track Progress →
                            </Link>
                          ) : isSearching ? (
                            <Link
                              href={`/client/radar?gigId=${item.id}`}
                              className="inline-block h-8 px-3.5 rounded-pill bg-[var(--brand-blue-soft)] hover:bg-[var(--brand-blue)]/25 text-[var(--text-primary)] font-bold text-xs leading-8 border border-[var(--brand-blue)]/40 transition-all"
                            >
                              Live Radar →
                            </Link>
                          ) : isCancelled ? (
                            <span className="text-[var(--text-secondary)] font-medium italic text-[11px]">
                              Refunded
                            </span>
                          ) : isRated ? (
                            <Link
                              href={`/client/workspace/${item.id}`}
                              className="text-[var(--text-primary)] underline decoration-[var(--brand-yellow)] decoration-2 hover:opacity-80 font-semibold"
                            >
                              Completed Summary →
                            </Link>
                          ) : (
                            <span className="text-[var(--text-secondary)] italic text-[11px]">
                              Unavailable
                            </span>
                          )}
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
    </div>
  );
}