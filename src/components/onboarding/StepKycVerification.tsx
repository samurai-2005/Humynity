"use client";

import { useState } from "react";
import { AlertCircle, ArrowLeft, Loader2, ShieldCheck } from "lucide-react";

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
const UPI_REGEX = /^[\w.-]{2,}@[a-z][a-z0-9.-]+$/i;

const INPUT_CLASS =
  "w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#0A0A0A] bg-white text-sm";
const LABEL_CLASS = "text-xs font-bold text-[#0A0A0A]";

export type PayoutMethod = "bank" | "upi";

export interface PayoutKycValues {
  panNumber: string;
  payoutMethod: PayoutMethod;
  details:
    | { accountName: string; accountNumber: string; ifsc: string }
    | { accountName: string; upiId: string };
}

interface StepKycVerificationProps {
  defaultName: string;
  /** Rejects with a user-readable message when saving fails. */
  onSubmit: (values: PayoutKycValues) => Promise<void>;
  /** Activates the profile without payout details. Rejects like onSubmit. */
  onSkip: () => Promise<void>;
  onBack: () => void;
}

export function StepKycVerification({
  defaultName,
  onSubmit,
  onSkip,
  onBack,
}: StepKycVerificationProps) {
  const [accountName, setAccountName] = useState(defaultName);
  const [panNumber, setPanNumber] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>("bank");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [upiId, setUpiId] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const getValidationError = (): string | null => {
    if (accountName.trim().length < 2) return "Please enter your full legal name.";
    if (!PAN_REGEX.test(panNumber.trim())) {
      return "PAN format should look like ABCDE1234F (10 characters).";
    }
    if (payoutMethod === "bank") {
      if (!ACCOUNT_NUMBER_REGEX.test(accountNumber.trim())) {
        return "Bank account number must be 9 to 18 digits.";
      }
      if (!IFSC_REGEX.test(ifsc.trim())) return "IFSC format should look like HDFC0001234.";
    } else if (!UPI_REGEX.test(upiId.trim())) {
      return "UPI ID should look like name@bank.";
    }
    if (!consentAccepted) return "Please confirm that these details are accurate.";
    return null;
  };

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setSubmitting(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = getValidationError();
    if (validationError) {
      setError(validationError);
      return;
    }
    const name = accountName.trim();
    run(() =>
      onSubmit({
        panNumber: panNumber.trim(),
        payoutMethod,
        details:
          payoutMethod === "bank"
            ? { accountName: name, accountNumber: accountNumber.trim(), ifsc: ifsc.trim() }
            : { accountName: name, upiId: upiId.trim() },
      })
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-6"
    >
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-pill bg-[#00AEEF]/20 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wider">
          <ShieldCheck className="w-3 h-3" />
          Step 4 of 4 · Payout KYC
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0A0A0A]">
          Link your PAN and payout account
        </h2>
        <p className="text-xs sm:text-sm text-[#0A0A0A]/70">
          Your PAN sets the TDS rate on your earnings. Payouts go to the account you link here.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-[13px] border border-[#EC008C] bg-[#EC008C]/10 flex items-start gap-2.5 text-xs font-semibold text-[#EC008C]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="kyc-legal-name" className={LABEL_CLASS}>
            Full Legal Name
          </label>
          <input
            id="kyc-legal-name"
            type="text"
            autoComplete="name"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="As registered with your bank"
            className={INPUT_CLASS}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="kyc-pan" className={LABEL_CLASS}>
            PAN Number
          </label>
          <input
            id="kyc-pan"
            type="text"
            maxLength={10}
            autoComplete="off"
            value={panNumber}
            onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
            placeholder="ABCDE1234F"
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex gap-2" role="group" aria-label="Payout method">
          {(["bank", "upi"] as const).map((method) => (
            <button
              key={method}
              type="button"
              aria-pressed={payoutMethod === method}
              onClick={() => {
                setPayoutMethod(method);
                setError(null);
              }}
              className={`flex-1 h-10 rounded-pill border-[1.5px] border-[#0A0A0A] text-xs font-bold cursor-pointer ${
                payoutMethod === method ? "bg-[#FFF200]" : "bg-white hover:bg-[#FFF200]/30"
              }`}
            >
              {method === "bank" ? "Bank Transfer" : "UPI"}
            </button>
          ))}
        </div>

        {payoutMethod === "bank" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="kyc-account-number" className={LABEL_CLASS}>
                Account Number
              </label>
              <input
                id="kyc-account-number"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Account number"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="kyc-ifsc" className={LABEL_CLASS}>
                IFSC Code
              </label>
              <input
                id="kyc-ifsc"
                type="text"
                maxLength={11}
                autoComplete="off"
                value={ifsc}
                onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                placeholder="HDFC0001234"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="kyc-upi" className={LABEL_CLASS}>
              UPI ID
            </label>
            <input
              id="kyc-upi"
              type="text"
              autoComplete="off"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@bank"
              className={INPUT_CLASS}
            />
          </div>
        )}
      </div>

      <label className="flex items-start gap-2.5 p-3.5 rounded-[13px] border border-[#0A0A0A]/25 bg-white text-xs font-medium cursor-pointer">
        <input
          type="checkbox"
          checked={consentAccepted}
          onChange={(e) => setConsentAccepted(e.target.checked)}
          className="w-4 h-4 mt-0.5 accent-[#00AEEF]"
        />
        <span>
          I confirm these details are accurate and consent to their use for PAN verification and payouts.
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="h-11 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => run(onSkip)}
            disabled={submitting}
            className="text-xs font-bold text-[#0A0A0A]/70 underline hover:text-[#0A0A0A] cursor-pointer disabled:opacity-40"
          >
            Finish KYC later
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-12 px-7 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            {submitting ? "Saving..." : "Activate Profile"}
          </button>
        </div>
      </div>
    </form>
  );
}
