"use client";

import Link from "next/link";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { BackButton } from "@/components/layout/BackButton";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { RoleNav } from "@/components/layout/RoleNav";

/** Compact header for the working areas: /client, /worker, /workspace, and /dashboard. */
export function RoleHeader() {
  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <HumynityWordmark className="text-xl sm:text-2xl" />
          </Link>
          <div className="flex items-center gap-3">
            <RoleNav />
            <ProfileDropdown />
          </div>
        </div>
      </header>
      <BackButton maxWidthClass="max-w-7xl" />
    </>
  );
}
