"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { getErrorMessage } from "@/components/auth/errors";
import { formatShortDate } from "@/components/ui/format";

export default function ProfilePage() {
  const { user, isExpert, logout } = useAuth();
  const router = useRouter();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!user) return null;

  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setDeleteConfirmText("");
    setDeleteError(null);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE") {
      setDeleteError('Please type "DELETE" to confirm.');
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch("/api/user/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete account.");
      }

      await logout();
      router.refresh();
      router.push("/login");
    } catch (err) {
      setDeleteError(getErrorMessage(err, "An unexpected error occurred."));
      setDeleting(false);
    }
  };

  const details = [
    { label: "Username (public)", value: `@${user.username}`, mono: true },
    { label: "Legal Name", value: user.fullName || "Not provided" },
    { label: "Email Address", value: user.email || "Not provided" },
    { label: "Phone / WhatsApp", value: user.whatsapp || "Not linked", mono: true },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] space-y-5 h-fit">
          <div className="flex items-center gap-4">
            <div
              className={`w-16 h-16 shrink-0 rounded-full border-[1.5px] border-[#0A0A0A] flex items-center justify-center text-xl font-bold ${
                isExpert ? "bg-[#FFF200]" : "bg-[#00AEEF]"
              }`}
            >
              {user.initials}
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-bold truncate">
                {user.fullName || user.username}
              </h2>
              <p className="text-xs font-mono text-[#0A0A0A]/65 truncate">@{user.username}</p>
            </div>
          </div>

          <dl className="space-y-3 pt-4 border-t border-[#0A0A0A]/15 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-[#0A0A0A]/60 font-medium">Expert onboarding</dt>
              <dd className="font-bold">{isExpert ? "Completed" : "Not started"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#0A0A0A]/60 font-medium">Member since</dt>
              <dd className="font-mono">{formatShortDate(user.createdAt)}</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-2 p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-5">
          <div>
            <h2 className="font-serif text-2xl font-bold">User Data</h2>
            <p className="text-xs text-[#0A0A0A]/65 mt-0.5">
              These details can&apos;t be edited, to keep task and payment records consistent.
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {details.map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-[13px] border-[1.5px] border-[#0A0A0A]/25 min-w-0"
              >
                <dt className="text-xs font-bold">{item.label}</dt>
                <dd className={`mt-1 text-sm break-words ${item.mono ? "font-mono" : ""}`}>
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="p-6 rounded-panel bg-white border-[1.5px] border-[#EC008C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg font-bold">Delete Account</h2>
          <p className="text-xs text-[#0A0A0A]/70 mt-0.5">
            Permanently deletes your profile, expert standing, and sign-in. This can&apos;t be undone.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDeleteModal(true)}
          className="btn-tactile h-10 px-5 shrink-0 rounded-pill border-[1.5px] border-[#EC008C] bg-[#EC008C]/10 text-xs font-bold text-[#EC008C] cursor-pointer"
        >
          Delete My Account
        </button>
      </div>

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="w-full max-w-md bg-white border-[1.5px] border-[#0A0A0A] rounded-panel p-6 shadow-[0_6px_0_#0A0A0A] space-y-5"
          >
            <div className="text-center space-y-2">
              <h2 id="delete-title" className="font-serif text-xl font-bold">
                Permanently delete account?
              </h2>
              <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">
                Your personal details, expert tier, and profile will be erased. Type{" "}
                <strong className="font-mono text-[#EC008C]">DELETE</strong> to confirm.
              </p>
            </div>

            <input
              type="text"
              aria-label="Type DELETE to confirm"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full h-11 px-4 text-center font-mono text-sm rounded-[13px] border-[1.5px] border-[#0A0A0A]"
            />

            {deleteError && (
              <p role="alert" className="text-xs font-semibold text-[#EC008C] text-center">
                {deleteError}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deleting}
                className="flex-1 h-11 rounded-pill border-[1.5px] border-[#0A0A0A] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleting || deleteConfirmText !== "DELETE"}
                className="flex-1 h-11 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#EC008C] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
