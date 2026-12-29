"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatINR } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";
import type { WorkplaceGig } from "@/lib/types";

type ReviewAction = "satisfied" | "revision" | "reassign" | "forfeit";

interface BuyerReviewPanelProps {
  gig: WorkplaceGig;
  /** Reassign and cancel also open up when the expert misses the deadline. */
  isOverdue: boolean;
  onChanged: () => Promise<void>;
}

export function BuyerReviewPanel({ gig, isOverdue, onChanged }: BuyerReviewPanelProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [pending, setPending] = useState<ReviewAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDelivered = gig.status === "delivered";
  const revisionHours = ((gig.time_limit_hours || 2) * 0.5).toFixed(1).replace(/\.0$/, "");

  const actions: Record<
    ReviewAction,
    { label: string; className: string; title: string; description: string; confirm: string }
  > = {
    satisfied: {
      label: "Approve and release payment",
      className: "bg-[#00AEEF] border-[#0A0A0A] shadow-[0_2px_0_#0A0A0A]",
      title: "Approve this delivery?",
      description: `This releases ${formatINR(Number(gig.base_budget) || 0)} to the expert and closes the task. You can't undo it.`,
      confirm: "Approve",
    },
    revision: {
      label: "Request a revision",
      className: "bg-[#FFF200] border-[#0A0A0A]",
      title: "Request a revision?",
      description: `The expert gets another ${revisionHours} hours. Tell them what to change in the workplace chat.`,
      confirm: "Request revision",
    },
    reassign: {
      label: "Find another expert",
      className: "bg-white border-[#0A0A0A]",
      title: "Find another expert?",
      description: "The current expert is removed, their links are cleared, and your task goes back on the radar.",
      confirm: "Find another",
    },
    forfeit: {
      label: "Cancel task",
      className: "bg-white border-[#EC008C] text-[#EC008C]",
      title: "Cancel this task?",
      description: "This closes the task and starts a refund of your payment.",
      confirm: "Cancel task",
    },
  };

  const available: ReviewAction[] = isDelivered
    ? ["satisfied", "revision", "reassign", "forfeit"]
    : ["reassign", "forfeit"];

  const handleConfirm = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/review", {
        method: "POST",
        headers: await getAuthHeaders(supabase),
        body: JSON.stringify({ gigId: gig.id, action: pending }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "That didn't work. Please try again.");
      } else if (pending === "reassign") {
        router.replace(`/buyer/radar?gigId=${gig.id}`);
        return;
      } else {
        setPending(null);
        await onChanged();
      }
    } catch {
      setError("Network error. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <section className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold">
          {isDelivered ? "Review the delivery" : isOverdue ? "The deadline has passed" : "Your expert is working"}
        </h2>
        <p className="text-xs text-[#0A0A0A]/70 mt-1">
          {isDelivered
            ? "Open the links, then decide what happens next."
            : isOverdue
            ? "You can keep waiting, find another expert, or cancel."
            : "The delivery links and your review options appear here once the work is submitted."}
        </p>
      </div>

      {(isDelivered || isOverdue) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {available.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => {
                setError(null);
                setPending(action);
              }}
              className={`min-h-11 px-4 rounded-pill border-[1.5px] text-xs font-bold cursor-pointer ${actions[action].className}`}
            >
              {actions[action].label}
            </button>
          ))}
        </div>
      )}

      {pending && (
        <ConfirmDialog
          title={actions[pending].title}
          description={actions[pending].description}
          confirmLabel={actions[pending].confirm}
          tone={pending === "forfeit" ? "danger" : "primary"}
          busy={busy}
          error={error}
          onConfirm={handleConfirm}
          onCancel={() => setPending(null)}
        />
      )}
    </section>
  );
}
