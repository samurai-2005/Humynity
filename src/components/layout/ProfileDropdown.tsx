"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Radar,
  Scale,
  Settings,
  Trophy,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { MagneticButton } from "@/components/ui/MagneticLink";

interface MenuLink {
  href: string;
  label: string;
  icon: LucideIcon;
}

export function ProfileDropdown() {
  const { user, isExpert, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  if (!user) return null;

  const handleSignOut = async () => {
    setOpen(false);
    await logout();
    router.refresh();
    router.push("/login");
  };

  const workLinks: MenuLink[] = [
    { href: "/client/post-job", label: "Post a Task", icon: PlusCircle },
    { href: "/dashboard", label: "My Posted Tasks", icon: LayoutDashboard },
    isExpert
      ? { href: "/worker/dashboard", label: "Expert Dashboard", icon: Radar }
      : { href: "/worker/onboarding", label: "Become an Expert", icon: Radar },
  ];

  const accountLinks: MenuLink[] = [
    { href: "/profile", label: "User Data", icon: User },
    { href: "/profile/settings", label: "Settings", icon: Settings },
    { href: "/profile/payout", label: "Payout", icon: Wallet },
    { href: "/client/settings/billing", label: "Payment & Billing", icon: CreditCard },
    { href: "/profile/legals", label: "Legals", icon: Scale },
    { href: "/profile/score", label: "My Score", icon: Award },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  ];

  const renderLink = ({ href, label, icon: Icon }: MenuLink) => (
    <Link
      key={href}
      href={href}
      onClick={() => setOpen(false)}
      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#0A0A0A] hover:bg-[#FFF200]/35 transition-colors"
    >
      <Icon className="w-4 h-4 text-[#0A0A0A]/75" />
      {label}
    </Link>
  );

  return (
    <div ref={containerRef} className="relative">
      <MagneticButton
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open profile menu"
        className="btn-tactile flex items-center gap-2.5 h-10 pl-1.5 pr-3 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white hover:bg-[#FFF200]/30 shadow-[0_2px_0_#0A0A0A] cursor-pointer"
      >
        <span
          className={`w-7 h-7 rounded-full border border-[#0A0A0A] flex items-center justify-center text-xs font-bold text-[#0A0A0A] ${
            isExpert ? "bg-[#FFF200]" : "bg-[#00AEEF]"
          }`}
        >
          {user.initials}
        </span>
        <span className="hidden sm:inline-block text-xs font-bold text-[#0A0A0A] max-w-[110px] truncate">
          @{user.username}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#0A0A0A] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </MagneticButton>

      {open && (
        <div className="absolute right-0 mt-2.5 w-64 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-[18px] bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] z-50 animate-fade-up">
          <div className="px-4 py-3 border-b border-[#0A0A0A]/15 bg-[#00AEEF]/10">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#0A0A0A] truncate">
                {user.fullName || `@${user.username}`}
              </p>
              {isExpert && (
                <span className="px-2 py-0.5 rounded-pill border border-[#0A0A0A] bg-[#FFF200] text-[10px] font-bold uppercase tracking-wider shrink-0">
                  Expert
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#0A0A0A]/70 truncate mt-0.5">{user.email}</p>
          </div>

          <div className="p-1.5 space-y-0.5">{workLinks.map(renderLink)}</div>
          <div className="p-1.5 space-y-0.5 border-t border-[#0A0A0A]/15">
            {accountLinks.map(renderLink)}
          </div>

          <div className="p-1.5 border-t border-[#0A0A0A]/15">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#EC008C] hover:bg-[#EC008C]/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
