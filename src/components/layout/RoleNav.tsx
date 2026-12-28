"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";

/** Buyer and expert entry points shared by SiteHeader and RoleHeader. */
export function RoleNav() {
  const pathname = usePathname() || "/";
  const { isExpert } = useAuth();

  const links = [
    {
      href: "/client/post-job",
      label: "Post a Task",
      active: pathname.startsWith("/client/post-job"),
    },
    {
      href: isExpert ? "/worker/dashboard" : "/worker/onboarding",
      label: isExpert ? "Expert Radar" : "Become an Expert",
      active: pathname.startsWith("/worker"),
    },
    { href: "/leaderboard", label: "Leaderboard", active: pathname === "/leaderboard" },
  ];

  return (
    <nav aria-label="Main" className="hidden md:flex items-center gap-1">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.active ? "page" : undefined}
          className={`inline-flex items-center h-10 px-4 rounded-pill text-xs font-bold border transition-colors ${
            link.active
              ? "bg-[#FFF200] border-[#0A0A0A] text-[#0A0A0A]"
              : "border-transparent text-[#0A0A0A]/80 hover:text-[#0A0A0A] hover:bg-[#FFF200]/30"
          }`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
