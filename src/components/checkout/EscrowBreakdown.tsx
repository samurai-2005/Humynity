import { getEscrowBreakdown, PLATFORM_FEE_PERCENT } from "@/components/checkout/escrow";
import { formatINR } from "@/components/ui/format";

/** Itemised total, exactly as /api/escrow/create-hold charges it. */
export function EscrowBreakdown({ budgetInr }: { budgetInr: number }) {
  const { budget, platformFee, total } = getEscrowBreakdown(budgetInr);
  return (
    <dl className="space-y-2.5 text-xs">
      <div className="flex justify-between gap-3">
        <dt className="text-[#0A0A0A]/70">Expert budget</dt>
        <dd className="font-mono font-bold">{formatINR(budget)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-[#0A0A0A]/70">Platform fee ({PLATFORM_FEE_PERCENT}%)</dt>
        <dd className="font-mono font-bold">{formatINR(platformFee)}</dd>
      </div>
      <div className="pt-3 border-t border-[#0A0A0A]/20 flex justify-between items-baseline gap-3 text-sm">
        <dt className="font-bold">Total payable</dt>
        <dd className="font-mono font-bold text-2xl">{formatINR(total)}</dd>
      </div>
    </dl>
  );
}
