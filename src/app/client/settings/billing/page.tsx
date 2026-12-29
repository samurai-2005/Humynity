"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { formatINR, formatShortDate } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";

interface EscrowReceipt {
  id: string;
  title: string | null;
  total_escrow: number | string | null;
  status: string;
  created_at: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
}

function describeReceipt(receipt: EscrowReceipt): { label: string; tone: string } {
  if (!receipt.razorpay_payment_id) return { label: "Not paid", tone: "bg-white" };
  if (receipt.status === "rated") return { label: "Released", tone: "bg-[#FFF200]" };
  if (receipt.status === "cancelled") return { label: "Cancelled", tone: "bg-[#EC008C]/15" };
  return { label: "In escrow", tone: "bg-[#00AEEF]/25" };
}

export default function ClientBillingPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);

  const [preferredUpi, setPreferredUpi] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [receipts, setReceipts] = useState<EscrowReceipt[] | "error" | null>(null);

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("gigs")
        .select("id, title, total_escrow, status, created_at, razorpay_order_id, razorpay_payment_id")
        .eq("poster_id", userId)
        .order("created_at", { ascending: false }),
    ]).then(([auth, gigs]) => {
      if (!isMounted) return;
      setPreferredUpi(auth.data.user?.user_metadata?.preferred_upi ?? "");
      if (gigs.error) console.error("[Billing] Load error:", gigs.error);
      setReceipts(gigs.error ? "error" : (gigs.data as EscrowReceipt[]));
    });
    return () => {
      isMounted = false;
    };
  }, [supabase, userId]);

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferredUpi.includes("@")) {
      setMessage({ tone: "error", text: "A UPI ID looks like name@okicici." });
      return;
    }
    setSaving(true);
    setMessage(null);
    const { error } = await supabase.auth.updateUser({ data: { preferred_upi: preferredUpi.trim() } });
    setSaving(false);
    setMessage(
      error
        ? { tone: "error", text: error.message || "We couldn't save your UPI ID. Please try again." }
        : { tone: "ok", text: "UPI ID saved." }
    );
  };

  if (!receipts) return <LoadingCard label="Loading your billing..." />;

  return (
    <div className="w-full space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold">Payment and billing</h1>
        <p className="text-sm text-[#0A0A0A]/70">Your payment preference and every escrow payment you&apos;ve made.</p>
      </div>

      <form
        onSubmit={handleSaveUpi}
        noValidate
        className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-4"
      >
        <div>
          <h2 className="font-serif text-xl font-bold">Preferred UPI ID</h2>
          <p className="text-xs text-[#0A0A0A]/70 mt-1">Keep the UPI ID you usually pay with on your account.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Preferred UPI ID"
            autoComplete="off"
            value={preferredUpi}
            onChange={(e) => setPreferredUpi(e.target.value)}
            placeholder="name@okicici"
            className="w-full sm:flex-1 min-w-0 h-11 px-3.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white font-mono text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="btn-tactile h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold shadow-[0_2px_0_#0A0A0A] cursor-pointer disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save UPI ID"}
          </button>
        </div>
        {message && (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={`text-xs font-bold ${message.tone === "error" ? "text-[#EC008C]" : ""}`}
          >
            {message.text}
          </p>
        )}
      </form>

      {receipts === "error" ? (
        <ErrorCard message="We couldn't load your payments. Please refresh the page." />
      ) : (
        <section className="rounded-panel bg-white border-[1.5px] border-[#0A0A0A] overflow-hidden">
          <h2 className="px-6 py-4 border-b border-[#0A0A0A]/15 font-serif text-xl font-bold">Escrow payments</h2>
          {receipts.length === 0 ? (
            <p className="px-6 py-8 text-sm text-[#0A0A0A]/65">Payments appear here once you post a task.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A0A0A]/5 border-b border-[#0A0A0A]/15">
                  <tr>
                    <th className="px-6 py-3 font-bold">Task</th>
                    <th className="px-6 py-3 font-bold">Date</th>
                    <th className="px-6 py-3 font-bold">Razorpay order</th>
                    <th className="px-6 py-3 font-bold text-right">Total</th>
                    <th className="px-6 py-3 font-bold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A0A0A]/10">
                  {receipts.map((receipt) => {
                    const { label, tone } = describeReceipt(receipt);
                    return (
                      <tr key={receipt.id}>
                        <td className="px-6 py-3.5 font-bold">{receipt.title || "Untitled task"}</td>
                        <td className="px-6 py-3.5 font-mono whitespace-nowrap">{formatShortDate(receipt.created_at)}</td>
                        <td className="px-6 py-3.5 font-mono text-[#0A0A0A]/65">{receipt.razorpay_order_id || "—"}</td>
                        <td className="px-6 py-3.5 font-mono font-bold text-right">
                          {formatINR(Number(receipt.total_escrow) || 0)}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <span className={`px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] text-[11px] font-bold whitespace-nowrap ${tone}`}>
                            {label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
