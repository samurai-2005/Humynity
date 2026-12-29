"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, CreditCard, Loader2, Lock, ShieldCheck } from "lucide-react";
import { useAuth, type AuthUser } from "@/components/auth/AuthProvider";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { getErrorMessage } from "@/components/auth/errors";
import { EscrowBreakdown } from "@/components/checkout/EscrowBreakdown";
import {
  createEscrowHold,
  dispatchPaidGig,
  getEscrowBreakdown,
  openRazorpayCheckout,
  type EscrowHold,
} from "@/components/checkout/escrow";
import {
  clearTaskDraft,
  composeDescription,
  readTaskDraft,
  type TaskDraft,
} from "@/components/checkout/task-draft";
import { formatINR } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";

/**
 * The matching window (5 minutes) starts when the order is created, not when it is paid, and dispatch
 * needs at least 60 seconds left. An order older than this is replaced instead of being reopened.
 */
const MAX_ORDER_AGE_MS = 2 * 60 * 1000;

type PaymentPhase = "idle" | "processing" | "paid" | "failed";

const PHASE_BADGE: Record<PaymentPhase, { label: string; className: string }> = {
  idle: { label: "Ready", className: "bg-white" },
  processing: { label: "In progress", className: "bg-[#00AEEF]" },
  paid: { label: "Authorized", className: "bg-[#FFF200]" },
  failed: { label: "Not paid", className: "bg-[#EC008C] text-white" },
};

function Checkout({ draft, user }: { draft: TaskDraft; user: AuthUser }) {
  const router = useRouter();
  const [phase, setPhase] = useState<PaymentPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const holdRef = useRef<{ hold: EscrowHold; createdAt: number } | null>(null);
  const { total } = getEscrowBreakdown(draft.budgetInr);

  /** Reuses a fresh unpaid order, so a retry doesn't leave duplicate tasks behind. */
  const getHold = async (): Promise<EscrowHold> => {
    const previous = holdRef.current;
    if (previous && Date.now() - previous.createdAt < MAX_ORDER_AGE_MS) return previous.hold;

    const createdAt = Date.now();
    const hold = await createEscrowHold({
      posterId: user.id,
      title: draft.title,
      description: composeDescription(draft),
      baseBudget: draft.budgetInr,
      timeLimit: draft.timeLimitHours,
      category: draft.category,
      selectedSkills: draft.skills,
    });
    holdRef.current = { hold, createdAt };

    if (previous) {
      // Best effort: an unpaid leftover only shows up as "Payment pending" in the buyer hub.
      getAuthHeaders(createClient())
        .then((headers) =>
          fetch("/api/workspace/review", {
            method: "POST",
            headers,
            body: JSON.stringify({ gigId: previous.hold.gigId, action: "forfeit" }),
          })
        )
        .catch((err) => console.error("[Payment] Stale order cleanup failed:", err));
    }
    return hold;
  };

  const handlePay = async () => {
    setPhase("processing");
    setError(null);
    try {
      const hold = await getHold();
      const result = await openRazorpayCheckout(hold, {
        title: draft.title,
        email: user.email,
        name: user.fullName,
      });
      if (result.status === "dismissed") {
        setError(result.reason ?? "You closed the payment window before paying. Nothing was charged.");
        setPhase("failed");
        return;
      }
      setPhase("paid");
      clearTaskDraft();
      await dispatchPaidGig(hold.gigId, result.paymentId, draft);
      router.replace(`/buyer/radar?gigId=${hold.gigId}`);
    } catch (err) {
      setError(getErrorMessage(err, "Something went wrong with the payment. Please try again."));
      setPhase("failed");
    }
  };

  const badge = PHASE_BADGE[phase];

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold">Protected escrow checkout</h1>
        <p className="text-sm text-[#0A0A0A]/70 mt-1">
          We start looking for your expert as soon as the payment is authorized.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-3 p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-5">
          <div className="border-b border-[#0A0A0A]/15 pb-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-[#FFF200] text-[11px] font-bold">
                {draft.category}
              </span>
              <span className="text-xs font-mono">{draft.timeLimitHours} hours to deliver</span>
            </div>
            <h2 className="font-serif text-2xl font-bold break-words">{draft.title}</h2>
            <p className="text-xs text-[#0A0A0A]/75 leading-relaxed whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
              {composeDescription(draft)}
            </p>
            <ul className="flex flex-wrap gap-1.5" aria-label="Required skills">
              {draft.skills.map((skill) => (
                <li key={skill} className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A]/30 text-[11px] font-semibold">
                  {skill}
                </li>
              ))}
            </ul>
          </div>

          <EscrowBreakdown budgetInr={draft.budgetInr} />

          <p className="p-3.5 rounded-input border border-[#0A0A0A]/20 bg-[#FFF200]/20 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>The expert is paid only after you approve the delivery in your shared workplace.</span>
          </p>
        </div>

        <div className="lg:col-span-2 p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-bold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#00AEEF]" />
              Payment
            </h2>
            <span className={`px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] text-[11px] font-bold ${badge.className}`}>
              {badge.label}
            </span>
          </div>

          {phase === "failed" && error && (
            <div role="alert" className="p-4 rounded-card border-[1.5px] border-[#EC008C] bg-[#EC008C]/10 space-y-1.5">
              <p className="flex items-center gap-2 font-bold text-sm text-[#EC008C]">
                <AlertTriangle className="w-5 h-5" />
                Payment not completed
              </p>
              <p className="text-xs text-[#0A0A0A]/80">{error}</p>
            </div>
          )}

          {phase === "paid" ? (
            <div role="status" data-celebrate="true" className="p-4 rounded-card border-[1.5px] border-[#0A0A0A] bg-[#FFF200] space-y-1.5">
              <p className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                Payment authorized
              </p>
              <p className="flex items-center gap-2 text-xs">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Alerting the best-matched expert...
              </p>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={phase === "processing"}
                onClick={handlePay}
                className="btn-tactile w-full h-12 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-[#0A0A0A] text-sm font-bold shadow-[0_2px_0_#0A0A0A] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {phase === "processing" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                {phase === "processing"
                  ? "Waiting for payment..."
                  : `${phase === "failed" ? "Try again" : "Pay"} · ${formatINR(total)}`}
              </button>
              <p className="text-[11px] text-center text-[#0A0A0A]/65">
                Paid securely through Razorpay: UPI, cards, netbanking, or wallets.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BuyerPaymentPage() {
  const { user } = useAuth();
  const [draft] = useState(() => readTaskDraft(user?.id));

  if (!user) return null;
  if (!draft) {
    return (
      <div className="max-w-xl w-full mx-auto mt-8 p-8 rounded-panel border-[1.5px] border-[#0A0A0A] text-center space-y-4">
        <h1 className="font-serif text-2xl font-bold">There&apos;s no brief to pay for</h1>
        <p className="text-sm text-[#0A0A0A]/70">Write your job brief first, then come back here to pay.</p>
        <Link
          href="/buyer/post-job"
          className="btn-tactile inline-flex items-center h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold shadow-[0_2px_0_#0A0A0A]"
        >
          Write a brief
        </Link>
      </div>
    );
  }
  return <Checkout draft={draft} user={user} />;
}
