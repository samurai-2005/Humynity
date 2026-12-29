"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, IndianRupee } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getErrorMessage } from "@/components/auth/errors";
import { ErrorCard, LoadingCard, NotExpertCard } from "@/components/profile/WorkerState";
import { formatINR, formatShortDate } from "@/components/ui/format";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { createClient } from "@/lib/supabase/client";
import type { WorkerGigRow, WorkerPayoutRow } from "@/lib/types";

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const UPI_PATTERN = /^[a-z0-9._-]{2,}@[a-z][a-z0-9]+$/;

const sumBudgets = (gigs: WorkerGigRow[]) =>
  gigs.reduce((sum, gig) => sum + (Number(gig.base_budget) || 0), 0);

const maskPan = (pan: string) => `${pan.slice(0, 2)}••••••${pan.slice(-2)}`;

async function postJson(supabase: SupabaseClient, url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: await getAuthHeaders(supabase),
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Request failed. Please try again.");
  }
}

export default function PayoutPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);

  const [worker, setWorker] = useState<WorkerPayoutRow | null>(null);
  const [gigs, setGigs] = useState<WorkerGigRow[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const [upiId, setUpiId] = useState("");
  const [panInput, setPanInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const fetchPayoutData = useCallback(
    (workerId: string) =>
      Promise.all([
        supabase
          .rpc("get_my_worker")
          .select(
            "pan_number, is_pan_verified, payout_method, account_holder_name, masked_account_number, ifsc_code, upi_id, terms_accepted"
          )
          .maybeSingle(),
        supabase
          .from("gigs")
          .select("id, title, base_budget, status, created_at, delivered_at")
          .eq("worker_id", workerId)
          .order("created_at", { ascending: false }),
      ]),
    [supabase]
  );

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    fetchPayoutData(userId).then(([workerResult, gigsResult]) => {
      if (!isMounted) return;
      // The form must never render without a trusted PAN read: saving without it would clear the PAN.
      if (workerResult.error) {
        console.error("[Payout] Load error:", workerResult.error);
        setState("error");
        return;
      }
      if (gigsResult.error) console.error("[Payout] Task history error:", gigsResult.error);
      const row = workerResult.data as WorkerPayoutRow | null;
      setWorker(row);
      setUpiId(row?.upi_id ?? "");
      setGigs(gigsResult.error ? null : (gigsResult.data as WorkerGigRow[]));
      setState("ready");
    });

    return () => {
      isMounted = false;
    };
  }, [fetchPayoutData, userId]);

  if (state === "loading") return <LoadingCard label="Loading payout details..." />;
  if (state === "error") {
    return <ErrorCard message="We couldn't load your payout details. Please refresh the page." />;
  }
  if (!userId || !worker?.terms_accepted) {
    return (
      <NotExpertCard description="Payouts are for experts. Finish onboarding to add your UPI ID or bank account." />
    );
  }

  const storedPan = worker.pan_number?.trim().toUpperCase() ?? "";
  const hasStoredPan = PAN_PATTERN.test(storedPan);
  const hasBank = worker.payout_method === "bank" && Boolean(worker.masked_account_number);

  const approved = gigs?.filter((gig) => gig.status === "rated") ?? [];
  const inEscrow = gigs?.filter((gig) => ["locked", "delivered"].includes(gig.status)) ?? [];

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaved(false);

    const nextUpi = upiId.trim().toLowerCase();
    const panNumber = hasStoredPan ? storedPan : panInput.trim().toUpperCase();

    if (!UPI_PATTERN.test(nextUpi)) {
      setFormError("Enter a valid UPI ID, like name@okbank.");
      return;
    }
    if (!PAN_PATTERN.test(panNumber)) {
      setFormError("Enter a valid PAN, like ABCDE1234F.");
      return;
    }

    setSaving(true);
    try {
      if (!worker.is_pan_verified) {
        await postJson(supabase, "/api/worker/verify-pan", {
          workerId: userId,
          panNumber,
          accountName: worker.account_holder_name || user.fullName,
        });
      }
      // payout-setup overwrites every payout column, so panNumber must always be sent.
      await postJson(supabase, "/api/worker/payout-setup", {
        workerId: userId,
        panNumber,
        payoutMethod: "upi",
        details: { upiId: nextUpi, accountName: worker.account_holder_name || user.fullName },
      });

      const [workerResult] = await fetchPayoutData(userId);
      if (workerResult.data) setWorker(workerResult.data as WorkerPayoutRow);
      setPanInput("");
      setSaved(true);
    } catch (err) {
      setFormError(getErrorMessage(err, "We couldn't save your UPI ID. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const accountRows = [
    { label: "Payout method", value: worker.payout_method?.toUpperCase() },
    { label: "Account holder", value: worker.account_holder_name },
    ...(worker.payout_method === "upi"
      ? [{ label: "UPI ID", value: worker.upi_id }]
      : [
          { label: "Account number", value: worker.masked_account_number },
          { label: "IFSC", value: worker.ifsc_code },
        ]),
    { label: "PAN", value: hasStoredPan ? maskPan(storedPan) : null },
  ];

  const stats = [
    {
      label: "Approved Earnings",
      value: gigs ? formatINR(sumBudgets(approved)) : "—",
      hint: "Before TDS",
    },
    {
      label: "Held in Escrow",
      value: gigs ? formatINR(sumBudgets(inEscrow)) : "—",
      hint: "Released when the buyer approves",
    },
    {
      label: "Approved Tasks",
      value: gigs ? String(approved.length) : "—",
      hint: `${inEscrow.length} in progress`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((stat, idx) => (
          <div
            key={stat.label}
            className={`p-5 rounded-panel border-[1.5px] border-[#0A0A0A] space-y-1 ${
              idx === 0 ? "bg-[#FFF200] shadow-[0_4px_0_#0A0A0A]" : "bg-white"
            }`}
          >
            <span className="text-xs font-bold text-[#0A0A0A]/75">
              {stat.label}
            </span>
            <p className="font-mono text-3xl font-bold">{stat.value}</p>
            <p className="text-[11px] text-[#0A0A0A]/70">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-4 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-5 h-5 text-[#00AEEF]" />
              <h2 className="font-serif text-xl font-bold">Current Payout Details</h2>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] text-[11px] font-bold shrink-0 ${
                worker.is_pan_verified ? "bg-[#FFF200]" : "bg-white"
              }`}
            >
              {worker.is_pan_verified && <CheckCircle2 className="w-3 h-3" />}
              {worker.is_pan_verified ? "PAN verified" : "PAN pending"}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs pt-2 border-t border-[#0A0A0A]/15">
            {accountRows.map((row) => (
              <div key={row.label} className="flex justify-between gap-3">
                <dt className="text-[#0A0A0A]/60">{row.label}</dt>
                <dd className="font-mono font-bold break-all text-right">{row.value || "Not added"}</dd>
              </div>
            ))}
          </dl>

          <Link
            href="/worker/settings/payouts"
            className="mt-auto text-xs font-bold underline decoration-[#00AEEF] decoration-2 underline-offset-4 w-fit"
          >
            {hasBank ? "Change bank account" : "Use a bank account instead"}
          </Link>
        </div>

        <form
          onSubmit={handleSaveUpi}
          className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <IndianRupee className="w-5 h-5 text-[#EC008C]" />
            <h2 className="font-serif text-xl font-bold">UPI Payout</h2>
          </div>

          {hasBank && (
            <p className="p-3 rounded-input border border-[#0A0A0A]/25 bg-[#FFF200]/25 text-xs">
              Saving a UPI ID replaces your linked bank account.
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="upi-input" className="text-xs font-bold">
              UPI ID
            </label>
            <input
              id="upi-input"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okbank"
              required
              className="w-full h-11 px-3.5 rounded-input border-[1.5px] border-[#0A0A0A] font-mono text-sm"
            />
          </div>

          {!hasStoredPan && (
            <div className="space-y-1.5">
              <label htmlFor="pan-input" className="text-xs font-bold">
                PAN
              </label>
              <input
                id="pan-input"
                type="text"
                value={panInput}
                onChange={(e) => setPanInput(e.target.value.toUpperCase())}
                placeholder="ABCDE1234F"
                maxLength={10}
                required
                className="w-full h-11 px-3.5 rounded-input border-[1.5px] border-[#0A0A0A] font-mono text-sm"
              />
              <p className="text-[11px] text-[#0A0A0A]/65">
                Needed for tax deduction (TDS) on your payouts.
              </p>
            </div>
          )}

          {formError && (
            <p role="alert" className="text-xs font-semibold text-[#EC008C]">
              {formError}
            </p>
          )}
          {saved && (
            <p role="status" className="text-xs font-bold">
              UPI ID saved.
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="btn-tactile h-10 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold shadow-[0_2px_0_#0A0A0A] disabled:opacity-60 cursor-pointer"
          >
            {saving ? "Saving..." : "Save UPI ID"}
          </button>
        </form>
      </div>

      <div className="rounded-panel bg-white border-[1.5px] border-[#0A0A0A] overflow-hidden">
        <h2 className="px-6 py-4 border-b border-[#0A0A0A]/15 font-serif text-xl font-bold">
          Approved Tasks
        </h2>
        {approved.length === 0 ? (
          <p className="px-6 py-8 text-sm text-[#0A0A0A]/65">
            {gigs
              ? "Tasks appear here once a buyer approves your delivery."
              : "We couldn't load your task history. Please refresh the page."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A0A0A]/5 border-b border-[#0A0A0A]/15 text-[11px]">
                <tr>
                  <th className="px-6 py-3 font-bold">Task</th>
                  <th className="px-6 py-3 font-bold">Delivered</th>
                  <th className="px-6 py-3 font-bold text-right">Amount before TDS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0A0A0A]/10">
                {approved.map((gig) => (
                  <tr key={gig.id}>
                    <td className="px-6 py-3.5 font-bold">{gig.title || "Untitled task"}</td>
                    <td className="px-6 py-3.5 font-mono">{formatShortDate(gig.delivered_at)}</td>
                    <td className="px-6 py-3.5 font-mono font-bold text-right">
                      {formatINR(Number(gig.base_budget) || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
