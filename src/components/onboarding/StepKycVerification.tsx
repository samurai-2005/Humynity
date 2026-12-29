"use client";

import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { getErrorMessage } from "@/components/auth/errors";
import type { KycValues } from "@/components/onboarding/kyc";
import { KycForm } from "@/components/onboarding/KycForm";
import { CARD_CLASS, ErrorNote, SECONDARY_BUTTON_CLASS, StepHeading } from "@/components/onboarding/ui";

interface StepKycVerificationProps {
  defaultName: string;
  panVerified: boolean;
  /** Both handlers reject with a user-readable message when saving fails. */
  onSubmit: (values: KycValues) => Promise<void>;
  onFinishLater: () => Promise<void>;
  onBack: () => void;
}

export function StepKycVerification({
  defaultName,
  panVerified,
  onSubmit,
  onFinishLater,
  onBack,
}: StepKycVerificationProps) {
  const [submitting, setSubmitting] = useState(false);
  const [savingLater, setSavingLater] = useState(false);
  const [laterError, setLaterError] = useState<string | null>(null);
  const busy = submitting || savingLater;

  const handleFinishLater = async () => {
    setSavingLater(true);
    setLaterError(null);
    try {
      await onFinishLater();
    } catch (err) {
      setLaterError(getErrorMessage(err, "Something went wrong. Please try again."));
    }
    setSavingLater(false);
  };

  return (
    <div className={CARD_CLASS}>
      <StepHeading
        title="Payment and PAN KYC"
        description="You need a verified PAN and a payout account before you can go online and receive tasks."
      />
      <KycForm
        panVerified={panVerified}
        defaultName={defaultName}
        submitLabel="Verify and go online"
        disabled={savingLater}
        onSubmit={onSubmit}
        onBusyChange={setSubmitting}
      />
      {laterError && <ErrorNote message={laterError} />}
      <div className="pt-6 border-t border-[#0A0A0A]/15 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} disabled={busy} className={SECONDARY_BUTTON_CLASS}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <button type="button" onClick={handleFinishLater} disabled={busy} className={SECONDARY_BUTTON_CLASS}>
          {savingLater ? "Saving..." : "Finish KYC Later (Stay Offline)"}
        </button>
      </div>
    </div>
  );
}
