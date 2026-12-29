"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { submitKyc, type KycValues } from "@/components/onboarding/kyc";
import { KycForm } from "@/components/onboarding/KycForm";
import { CARD_CLASS, StepHeading } from "@/components/onboarding/ui";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { createClient } from "@/lib/supabase/client";

interface PayoutRow {
  is_pan_verified: boolean | null;
  payout_method: string | null;
  account_holder_name: string | null;
  ifsc_code: string | null;
  upi_id: string | null;
}

/** Finishes KYC that was skipped in onboarding, and changes the linked payout account later on. */
export default function PayoutSettingsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [loaded, setLoaded] = useState<PayoutRow | "error" | null>(null);

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    supabase
      .from("workers")
      .select("is_pan_verified, payout_method, account_holder_name, ifsc_code, upi_id")
      .eq("worker_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) console.error("[Payout settings] Load error:", error);
        setLoaded(error || !data ? "error" : (data as PayoutRow));
      });
    return () => {
      isMounted = false;
    };
  }, [supabase, userId]);

  if (!user || !loaded) return <LoadingCard label="Loading payout settings..." />;
  if (loaded === "error") {
    return <ErrorCard message="We couldn't load your payout settings. Please refresh the page." />;
  }

  const handleSubmit = async (values: KycValues) => {
    await submitKyc(supabase, user.id, values);
    router.push("/expert");
  };

  return (
    <div className="max-w-3xl w-full mx-auto">
      <div className={CARD_CLASS}>
        <StepHeading
          title="Payout and PAN KYC"
          description="You need a verified PAN and a payout account before you can go online. Saving replaces the account linked now."
        />
        <KycForm
          panVerified={loaded.is_pan_verified === true}
          defaultName={loaded.account_holder_name || user.fullName}
          defaultMethod={loaded.payout_method === "upi" ? "upi" : "bank"}
          defaultUpiId={loaded.upi_id ?? ""}
          defaultIfsc={loaded.ifsc_code ?? ""}
          submitLabel="Save payout details"
          onSubmit={handleSubmit}
        />
      </div>
    </div>
  );
}
