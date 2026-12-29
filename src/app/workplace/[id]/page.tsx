"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useReportWorkplaceRole } from "@/components/layout/ProfileMode";
import { LoadingCard } from "@/components/profile/WorkerState";
import { formatDuration, formatINR, toStringList } from "@/components/ui/format";
import { BuyerReviewPanel } from "@/components/workplace/BuyerReviewPanel";
import { DeliverySubmitPanel } from "@/components/workplace/DeliverySubmitPanel";
import { ParticipantsInfoPanel } from "@/components/workplace/ParticipantsInfoPanel";
import { isHttpUrl, type WorkplaceRole } from "@/components/workplace/types";
import { VideoIntegrationPanel } from "@/components/workplace/VideoIntegrationPanel";
import { WorkplaceChatPanel } from "@/components/workplace/WorkplaceChatPanel";
import { createClient } from "@/lib/supabase/client";
import type { WorkplaceGig } from "@/lib/types";

const POLL_MS = 10000;

const STATUS: Record<string, { label: string; tone: string; escrow: string }> = {
  locked: { label: "In progress", tone: "bg-[#00AEEF]/25", escrow: "Held in escrow" },
  delivered: { label: "In review", tone: "bg-[#FFF200]", escrow: "Held in escrow" },
  rated: { label: "Completed", tone: "bg-[#FFF200]", escrow: "Approved" },
  cancelled: { label: "Cancelled", tone: "bg-[#EC008C]/15", escrow: "Cancelled" },
};

/** Revisions get half of the original time, counted from when the revision was requested. */
function getDeadline(gig: WorkplaceGig): number | null {
  if (gig.status !== "locked" || !gig.locked_at) return null;
  const hours = (gig.time_limit_hours || 2) * ((gig.revision_count ?? 0) > 0 ? 0.5 : 1);
  return Date.parse(gig.locked_at) + hours * 3600 * 1000;
}

function DeliveryLinks({ gig }: { gig: WorkplaceGig }) {
  const links = [
    { label: "Open preview", url: gig.preview_file_url },
    { label: "Open source files", url: gig.source_file_url },
  ].filter((link) => isHttpUrl(link.url));
  if (links.length === 0) return null;
  return (
    <section className="p-5 rounded-panel border-[1.5px] border-[#0A0A0A] bg-[#FFF200]/25 flex flex-wrap items-center gap-3">
      <h2 className="font-serif text-lg font-bold mr-auto">Delivery</h2>
      {links.map((link) => (
        <a
          key={link.label}
          href={link.url ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold"
        >
          {link.label}
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      ))}
    </section>
  );
}

function Outcome({ gig, role }: { gig: WorkplaceGig; role: WorkplaceRole }) {
  const amount = formatINR(Number(gig.base_budget) || 0);
  const isBuyer = role === "client";
  const isApproved = gig.status === "rated";
  const text = isApproved
    ? isBuyer
      ? `You approved the delivery, and ${amount} is on its way to the expert.`
      : `The buyer approved your work. Your ${amount} payout, less TDS, goes to your linked account.`
    : isBuyer
    ? "This task is closed. Any payment held for it goes back to your original payment method."
    : "The buyer cancelled this task. Your slot is free for new tasks.";
  return (
    <section
      data-celebrate={isApproved || undefined}
      className={`p-6 rounded-panel border-[1.5px] border-[#0A0A0A] space-y-4 ${
        isApproved ? "bg-[#FFF200] shadow-[0_4px_0_#0A0A0A]" : "bg-[#EC008C]/10"
      }`}
    >
      <div className="space-y-1">
        <h2 className="font-serif text-2xl font-bold">{isApproved ? "Task approved" : "Task cancelled"}</h2>
        <p className="text-sm">{text}</p>
      </div>
      <Link
        href={isBuyer ? "/buyer" : isApproved ? "/profile/payout" : "/expert"}
        className="inline-flex items-center h-10 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold"
      >
        {isBuyer ? "Back to Buyer Hub" : isApproved ? "View payouts" : "Back to Expert Radar"}
      </Link>
    </section>
  );
}

export default function WorkplacePage() {
  const { id: gigId } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);

  const [gig, setGig] = useState<WorkplaceGig | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [now, setNow] = useState(() => Date.now());

  const loadGig = useCallback(async () => {
    const { data, error } = await supabase.from("gigs").select("*").eq("id", gigId).maybeSingle();
    if (error) {
      console.error("[Workplace] Load error:", error);
      // Keep showing the last known state through a brief network problem.
      setLoadState((prev) => (prev === "loading" ? "error" : prev));
      return;
    }
    setGig(data as WorkplaceGig | null);
    setLoadState("ready");
  }, [gigId, supabase]);

  useEffect(() => {
    if (!userId) return;
    const initial = setTimeout(loadGig, 0);
    const poll = setInterval(loadGig, POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const channel = supabase
      .channel(`workplace_gig_${gigId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "gigs", filter: `id=eq.${gigId}` },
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

  const role: WorkplaceRole | null =
    !gig || !userId
      ? null
      : gig.poster_id === userId
      ? "client"
      : gig.worker_id === userId
      ? "specialist"
      : null;
  useReportWorkplaceRole(role);
  const belongsOnRadar =
    role === "client" && ["pending_payment", "searching", "unmatched"].includes(gig?.status ?? "");

  useEffect(() => {
    if (belongsOnRadar) router.replace(`/buyer/radar?gigId=${gigId}`);
  }, [belongsOnRadar, gigId, router]);

  if (loadState === "loading" || belongsOnRadar) return <LoadingCard label="Opening your workplace..." />;

  if (!gig || !role) {
    const failed = loadState === "error";
    return (
      <div role="alert" className="max-w-lg w-full mx-auto mt-10 p-8 rounded-panel border-[1.5px] border-[#0A0A0A] text-center space-y-4">
        <h1 className="font-serif text-2xl font-bold">
          {failed ? "We couldn't open this workplace" : "You don't have access to this workplace"}
        </h1>
        <p className="text-sm text-[#0A0A0A]/70">
          {failed
            ? "Check your connection, then refresh the page."
            : "Only the buyer and the assigned expert can open it. The task may have been reassigned, or the link may be wrong."}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/buyer" className="inline-flex items-center h-10 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold">
            Buyer Hub
          </Link>
          <Link href="/expert" className="inline-flex items-center h-10 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold">
            Expert Radar
          </Link>
        </div>
      </div>
    );
  }

  const isBuyer = role === "client";
  const isLive = gig.status === "locked" || gig.status === "delivered";
  const isRevision = gig.status === "locked" && (gig.revision_count ?? 0) > 0;
  const deadline = getDeadline(gig);
  const secondsLeft = deadline === null ? null : Math.max(0, Math.floor((deadline - now) / 1000));
  const isOverdue = secondsLeft === 0;
  const status = STATUS[gig.status] ?? { label: gig.status, tone: "bg-white", escrow: "Held in escrow" };
  const skills = toStringList(gig.required_skills);

  return (
    <div className="space-y-6">
      <div className="space-y-4 border-b border-[#0A0A0A] pb-5">
        <Link
          href={isBuyer ? "/buyer" : "/expert"}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0A0A0A]/65 hover:text-[#0A0A0A]"
        >
          <ArrowLeft className="w-4 h-4" />
          {isBuyer ? "Back to Buyer Hub" : "Back to Expert Radar"}
        </Link>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-[#00AEEF]/20 text-[11px] font-bold">
                {gig.primary_category}
              </span>
              <span className={`px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] text-[11px] font-bold ${status.tone}`}>
                {isRevision ? `Revision ${gig.revision_count}` : status.label}
              </span>
              <span className="text-xs font-mono text-[#0A0A0A]/60">ID {gig.id.slice(0, 8)}</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold break-words">
              {gig.title || "Untitled task"}
            </h1>
          </div>
          {secondsLeft !== null && (
            <div
              role="timer"
              className={`inline-flex items-center gap-2.5 px-5 h-12 rounded-pill border-[1.5px] shrink-0 w-fit ${
                secondsLeft < 1800
                  ? "border-[#EC008C] bg-[#EC008C]/10 text-[#EC008C]"
                  : "border-[#0A0A0A] bg-[#FFF200]"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span className="font-mono text-lg font-bold">{formatDuration(secondsLeft)}</span>
              <span className="text-xs font-bold">{isOverdue ? "Overdue" : "left"}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {!isLive && <Outcome gig={gig} role={role} />}
          {gig.status !== "locked" && gig.status !== "cancelled" && <DeliveryLinks gig={gig} />}
          {isLive && isBuyer && <BuyerReviewPanel gig={gig} isOverdue={isOverdue} onChanged={loadGig} />}
          {!isBuyer && gig.status === "locked" && (
            <DeliverySubmitPanel key={gig.revision_count ?? 0} gig={gig} onSubmitted={loadGig} />
          )}
          {!isBuyer && gig.status === "delivered" && (
            <section className="p-6 rounded-panel border-[1.5px] border-[#0A0A0A] bg-[#00AEEF]/10 space-y-1">
              <h2 className="font-serif text-xl font-bold">Waiting for the buyer&apos;s review</h2>
              <p className="text-xs text-[#0A0A0A]/75">
                The timer is stopped and your slot is free, so you can accept another task meanwhile.
              </p>
            </section>
          )}
          {isLive && (
            <>
              <VideoIntegrationPanel />
              <WorkplaceChatPanel key={gig.id} gigId={gig.id} currentRole={role} />
            </>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          <ParticipantsInfoPanel
            currentRole={role}
            posterId={gig.poster_id}
            workerId={gig.worker_id}
            budget={Number(gig.base_budget) || 0}
            escrowLabel={status.escrow}
            previewSubmitted={Boolean(gig.preview_file_url)}
            sourceSubmitted={Boolean(gig.source_file_url)}
          />
          <section className="p-5 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-4">
            <h2 className="font-serif text-lg font-bold">Task brief</h2>
            <p className="text-xs leading-relaxed whitespace-pre-wrap break-words max-h-96 overflow-y-auto">
              {gig.description || "The buyer didn't add a description."}
            </p>
            {isHttpUrl(gig.github_url) && (
              <a
                href={gig.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold underline decoration-[#00AEEF] decoration-2 underline-offset-4"
              >
                Open repository
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {skills.length > 0 && (
              <ul aria-label="Required skills" className="flex flex-wrap gap-1.5 pt-3 border-t border-[#0A0A0A]/15">
                {skills.map((skill) => (
                  <li key={skill} className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-[#FFF200] text-[11px] font-bold">
                    {skill}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
