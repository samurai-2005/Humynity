"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { getErrorMessage } from "@/components/auth/errors";
import type { KycValues, PayoutMethod } from "@/components/onboarding/kyc";
import { ErrorNote, INPUT_CLASS, PRIMARY_BUTTON_CLASS } from "@/components/onboarding/ui";

// These match the server-side checks in /api/worker/verify-pan and /api/worker/payout-setup.
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
const UPI_REGEX = /^[a-z0-9.\-_]{2,256}@[a-z]{2,64}$/;

interface KycFormProps {
  panVerified: boolean;
  defaultName: string;
  defaultMethod?: PayoutMethod;
  defaultUpiId?: string;
  defaultIfsc?: string;
  submitLabel: string;
  disabled?: boolean;
  /** Rejects with a user-readable message when saving fails. */
  onSubmit: (values: KycValues) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
}

function Field({ id, label, hint, className = "", ...input }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-bold block">
        {label}
      </label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        spellCheck={false}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`${INPUT_CLASS} ${className}`}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] text-[#0A0A0A]/65">
          {hint}
        </p>
      )}
    </div>
  );
}

/** PAN and payout account in one form. Used by onboarding and by payout settings. */
export function KycForm({
  panVerified,
  defaultName,
  defaultMethod = "bank",
  defaultUpiId = "",
  defaultIfsc = "",
  submitLabel,
  disabled = false,
  onSubmit,
  onBusyChange,
}: KycFormProps) {
  const [panNumber, setPanNumber] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(defaultMethod);
  const [accountName, setAccountName] = useState(defaultName);
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState(defaultIfsc);
  const [upiId, setUpiId] = useState(defaultUpiId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBank = payoutMethod === "bank";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pan = panNumber.trim();
    const name = accountName.trim();
    const account = accountNumber.replace(/\s+/g, "");
    const upi = upiId.trim().toLowerCase();

    const message =
      !panVerified && !PAN_REGEX.test(pan)
        ? "A PAN has 10 characters, like ABCDE1234F."
        : !name
        ? "Enter the account holder's name."
        : isBank && !ACCOUNT_NUMBER_REGEX.test(account)
        ? "A bank account number has 9 to 18 digits."
        : isBank && !IFSC_REGEX.test(ifsc.trim())
        ? "An IFSC code looks like HDFC0001234."
        : !isBank && !UPI_REGEX.test(upi)
        ? "A UPI ID looks like name@okicici."
        : null;
    setError(message);
    if (message) return;

    setBusy(true);
    onBusyChange?.(true);
    try {
      await onSubmit({
        panNumber: panVerified ? null : pan,
        payoutMethod,
        details: isBank
          ? { accountName: name, accountNumber: account, ifsc: ifsc.trim() }
          : { accountName: name, upiId: upi },
      });
    } catch (err) {
      setError(getErrorMessage(err, "Something went wrong. Please try again."));
    }
    setBusy(false);
    onBusyChange?.(false);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="font-serif text-lg font-bold mb-3">Tax verification</legend>
        {panVerified ? (
          <p className="p-3.5 rounded-input border border-[#0A0A0A] bg-[#FFF200]/30 flex items-center gap-2.5 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Your PAN is verified.
          </p>
        ) : (
          <Field
            id="kyc-pan"
            label="PAN"
            hint="TDS on your earnings is 1% with a verified PAN and 5% without one."
            maxLength={10}
            value={panNumber}
            onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
            placeholder="ABCDE1234F"
            className="font-mono tracking-widest"
          />
        )}
      </fieldset>

      <fieldset className="space-y-4 pt-6 border-t border-[#0A0A0A]/15">
        <legend className="sr-only">Payout account</legend>
        <p aria-hidden="true" className="font-serif text-lg font-bold">
          Payout account
        </p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Payout method">
          {(["bank", "upi"] as const).map((method) => (
            <button
              key={method}
              type="button"
              aria-pressed={payoutMethod === method}
              onClick={() => {
                setPayoutMethod(method);
                setError(null);
              }}
              className={`h-11 rounded-pill border-[1.5px] border-[#0A0A0A] text-xs font-bold cursor-pointer ${
                payoutMethod === method ? "bg-[#00AEEF]" : "bg-white hover:bg-[#00AEEF]/15"
              }`}
            >
              {method === "bank" ? "Bank account" : "UPI"}
            </button>
          ))}
        </div>

        <Field
          id="kyc-name"
          label="Account holder name"
          autoComplete="name"
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="As registered with your bank"
        />
        {isBank ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              id="kyc-account"
              label="Account number"
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="font-mono"
            />
            <Field
              id="kyc-ifsc"
              label="IFSC code"
              maxLength={11}
              value={ifsc}
              onChange={(e) => setIfsc(e.target.value.toUpperCase())}
              placeholder="HDFC0001234"
              className="font-mono"
            />
          </div>
        ) : (
          <Field
            id="kyc-upi"
            label="UPI ID"
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="name@okicici"
            className="font-mono"
          />
        )}
      </fieldset>

      {error && <ErrorNote message={error} />}
      <button type="submit" disabled={busy || disabled} className={`${PRIMARY_BUTTON_CLASS} w-full`}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {busy ? "Verifying..." : submitLabel}
      </button>
    </form>
  );
}
