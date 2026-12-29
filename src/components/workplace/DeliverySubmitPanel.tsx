"use client";

import { useMemo, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { getAuthHeaders } from "@/components/auth/api-headers";
import { isHttpUrl } from "@/components/workplace/types";
import { createClient } from "@/lib/supabase/client";
import type { WorkplaceGig } from "@/lib/types";

const FIELDS = [
  { key: "previewUrl", label: "Preview link", placeholder: "https://... a preview the buyer can open" },
  { key: "sourceUrl", label: "Source link", placeholder: "https://... repository or final files" },
] as const;

/** Lets the assigned expert deliver, or redeliver after a revision request. */
export function DeliverySubmitPanel({
  gig,
  onSubmitted,
}: {
  gig: WorkplaceGig;
  onSubmitted: () => Promise<void>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [links, setLinks] = useState({
    previewUrl: gig.preview_file_url ?? "",
    sourceUrl: gig.source_file_url ?? "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRevision = (gig.revision_count ?? 0) > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const previewUrl = links.previewUrl.trim();
    const sourceUrl = links.sourceUrl.trim();
    if (!previewUrl && !sourceUrl) {
      setError("Add at least one link.");
      return;
    }
    if ([previewUrl, sourceUrl].some((url) => url && !isHttpUrl(url))) {
      setError("Links must start with http:// or https://.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/submit", {
        method: "POST",
        headers: await getAuthHeaders(supabase),
        body: JSON.stringify({ gigId: gig.id, previewUrl, sourceUrl }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) setError(data?.error || "We couldn't submit your work. Please try again.");
      else await onSubmitted();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-4"
    >
      <div>
        <h2 className="font-serif text-xl font-bold">
          {isRevision ? "Submit your revision" : "Deliver your work"}
        </h2>
        <p className="text-xs text-[#0A0A0A]/70 mt-1">
          Share a preview link, a source link, or both. The buyer reviews them before your payout.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {FIELDS.map(({ key, label, placeholder }) => (
          <div key={key} className="space-y-1.5">
            <label htmlFor={key} className="text-xs font-bold">
              {label}
            </label>
            <input
              id={key}
              type="url"
              value={links[key]}
              onChange={(e) => setLinks((prev) => ({ ...prev, [key]: e.target.value }))}
              placeholder={placeholder}
              className="w-full h-11 px-3.5 rounded-input border-[1.5px] border-[#0A0A0A] bg-white text-sm"
            />
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="p-3 rounded-input border border-[#EC008C] bg-[#EC008C]/10 text-xs font-semibold text-[#EC008C]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={submitting}
        className="btn-tactile inline-flex items-center gap-2 h-11 px-7 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold shadow-[0_2px_0_#0A0A0A] cursor-pointer disabled:opacity-60"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        {submitting ? "Submitting..." : "Submit for review"}
      </button>
    </form>
  );
}
