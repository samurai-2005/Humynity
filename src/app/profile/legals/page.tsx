"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, FileText, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { formatShortDate } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";

const DOCUMENTS = [
  { title: "Platform Terms", href: "/terms" },
  { title: "Protected Escrow & Payments", href: "/terms#escrow" },
  { title: "Confidentiality & IP", href: "/terms#confidentiality" },
  { title: "Privacy & Data Handling", href: "/terms#privacy" },
];

interface ComplianceRow {
  terms_accepted: boolean | null;
  terms_accepted_at: string | null;
  is_pan_verified: boolean | null;
}

export default function LegalsPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [worker, setWorker] = useState<ComplianceRow | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    const load = async () => {
      const { data, error } = await supabase
        .from("workers")
        .select("terms_accepted, terms_accepted_at, is_pan_verified")
        .eq("worker_id", userId)
        .maybeSingle();
      if (!isMounted) return;
      if (error) console.error("[Legals] Load error:", error);
      setWorker(data as ComplianceRow | null);
      setState(error ? "error" : "ready");
    };

    load();
    return () => {
      isMounted = false;
    };
  }, [supabase, userId]);

  const isExpert = Boolean(worker?.terms_accepted);
  const isVerified = Boolean(worker?.is_pan_verified);

  return (
    <div className="space-y-6">
      {state === "loading" && <LoadingCard label="Loading compliance status..." />}
      {state === "error" && (
        <ErrorCard message="We couldn't load your compliance status. Please refresh the page." />
      )}
      {state === "ready" && (
        <div className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-[13px] border-[1.5px] border-[#0A0A0A] flex items-center justify-center shrink-0 ${
                isVerified ? "bg-[#FFF200]" : "bg-white"
              }`}
            >
              {isVerified ? <ShieldCheck className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold">PAN &amp; Tax Status</h2>
              <p className="text-xs text-[#0A0A0A]/70 mt-0.5">
                {isVerified
                  ? "Your PAN is on file and verified."
                  : isExpert
                  ? "Add your PAN to receive payouts with the lower TDS rate."
                  : "PAN is only needed if you work as an expert."}
              </p>
            </div>
          </div>
          {isExpert && !isVerified ? (
            <Link
              href="/worker/settings/payouts"
              className="btn-tactile inline-flex items-center justify-center h-10 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold shrink-0"
            >
              Add PAN
            </Link>
          ) : (
            <span className="px-3 py-1 rounded-pill border border-[#0A0A0A] text-xs font-bold uppercase tracking-wider shrink-0 w-fit">
              {isVerified ? "Verified" : "Not needed"}
            </span>
          )}
        </div>
      )}

      <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-bold">Agreements</h2>
          {isExpert && (
            <p className="text-xs text-[#0A0A0A]/65 mt-0.5">
              Specialist Agreement accepted on {formatShortDate(worker?.terms_accepted_at)}.
            </p>
          )}
        </div>
        <ul className="divide-y divide-[#0A0A0A]/15">
          {DOCUMENTS.map((doc) => (
            <li key={doc.href} className="py-4 flex items-center justify-between gap-3">
              <span className="flex items-center gap-3 text-sm font-bold">
                <FileText className="w-4 h-4 text-[#00AEEF] shrink-0" />
                {doc.title}
              </span>
              <Link
                href={doc.href}
                aria-label={`Read ${doc.title}`}
                className="text-xs font-bold underline decoration-[#00AEEF] decoration-2 underline-offset-4"
              >
                Read
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
