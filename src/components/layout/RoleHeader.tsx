"use client";

import Link from "next/link";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { BackButton } from "@/components/layout/BackButton";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";

/** Compact header for the working areas: /buyer, /expert, and /workplace. */
export function RoleHeader() {
  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <HumynityWordmark className="text-2xl" />
          </Link>
          <ProfileDropdown />
        </div>
      </header>
      <BackButton />
    </>
  );
}
