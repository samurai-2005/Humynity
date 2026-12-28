"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";

interface BackButtonProps {
  maxWidthClass?: "max-w-6xl" | "max-w-7xl";
}

// Tracks in-app navigations so router.back() is only used when the user came from inside the app.
let lastTrackedPath: string | null = null;
let internalNavCount = 0;

const HISTORY_BACK_ROUTES = new Set([
  "/profile",
  "/profile/legals",
  "/profile/settings",
  "/profile/payout",
  "/profile/score",
  "/client/settings/billing",
  "/leaderboard",
  "/community",
  "/terms",
]);

/** Fixed parent for routes where browser history would be misleading (e.g. after checkout). */
function getParentRoute(pathname: string): { href: string; label: string } {
  if (pathname.startsWith("/client/post-job/")) {
    return { href: "/client/post-job", label: "Back to Categories" };
  }
  if (pathname.startsWith("/client/")) {
    return { href: "/dashboard", label: "Back to Dashboard" };
  }
  if (pathname.startsWith("/worker/settings/") || pathname.startsWith("/workspace/")) {
    return { href: "/worker/dashboard", label: "Back to Dashboard" };
  }
  return { href: "/", label: "Back" };
}

export function BackButton({ maxWidthClass = "max-w-6xl" }: BackButtonProps) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { status } = useAuth();

  useEffect(() => {
    if (lastTrackedPath !== null && lastTrackedPath !== pathname) {
      internalNavCount += 1;
    }
    lastTrackedPath = pathname;
  }, [pathname]);

  if (pathname === "/") return null;

  const usesHistory = HISTORY_BACK_ROUTES.has(pathname);
  const parent = getParentRoute(pathname);

  const handleBack = () => {
    if (!usesHistory) {
      router.push(parent.href);
    } else if (internalNavCount > 0) {
      router.back();
    } else {
      router.push(status === "signed-in" ? "/dashboard" : "/");
    }
  };

  return (
    <div className="w-full bg-white">
      <div className={`${maxWidthClass} mx-auto px-4 sm:px-6 pt-1 pb-2`}>
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0A0A0A]/65 hover:text-[#0A0A0A] transition-colors cursor-pointer py-0.5"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>{usesHistory ? "Back" : parent.label}</span>
        </button>
      </div>
    </div>
  );
}
