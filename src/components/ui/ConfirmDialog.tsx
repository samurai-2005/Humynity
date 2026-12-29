"use client";

import { useEffect, useRef } from "react";

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Mount it to open it. The native modal dialog handles focus trapping and Escape. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = "Go back",
  tone = "primary",
  busy = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-panel border-[1.5px] border-[#0A0A0A] bg-white p-6 text-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] backdrop:bg-[#0A0A0A]/50"
    >
      <div className="space-y-4">
        <h2 id="confirm-title" className="font-serif text-xl font-bold">
          {title}
        </h2>
        <p className="text-xs leading-relaxed text-[#0A0A0A]/75">{description}</p>
        {error && (
          <p role="alert" className="p-3 rounded-input border border-[#EC008C] bg-[#EC008C]/10 text-xs font-semibold text-[#EC008C]">
            {error}
          </p>
        )}
        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 min-h-11 px-3 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`flex-1 min-h-11 px-3 rounded-pill border-[1.5px] border-[#0A0A0A] text-xs font-bold cursor-pointer disabled:opacity-50 ${
              tone === "danger" ? "bg-[#EC008C] text-white" : "bg-[#00AEEF] text-[#0A0A0A]"
            }`}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
