"use client";

import Link from "next/link";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { useAuth } from "@/components/auth/AuthProvider";
import { BackButton } from "@/components/layout/BackButton";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { RoleNav } from "@/components/layout/RoleNav";
import { MagneticLink } from "@/components/ui/MagneticLink";

export function SiteHeader() {
  const { status } = useAuth();

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <span data-interactive="word" className="hover-word">
              <HumynityWordmark className="text-2xl sm:text-[26px]" />
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {status === "signed-in" && (
              <>
                <RoleNav />
                <ProfileDropdown />
              </>
            )}
            {status === "signed-out" && (
              <>
                <MagneticLink
                  href="/login"
                  className="btn-tactile inline-flex items-center h-9 sm:h-10 px-4 sm:px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] hover:bg-[#F5E700] text-xs font-bold text-[#0A0A0A] shadow-[0_2px_0_#0A0A0A]"
                >
                  Login
                </MagneticLink>
                <MagneticLink
                  href="/signup"
                  className="btn-tactile inline-flex items-center h-9 sm:h-10 px-4 sm:px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold text-[#0A0A0A] shadow-[0_2px_0_#0A0A0A]"
                >
                  Sign Up
                </MagneticLink>
              </>
            )}
          </div>
        </div>
      </header>
      <BackButton maxWidthClass="max-w-6xl" />
    </>
  );
}
