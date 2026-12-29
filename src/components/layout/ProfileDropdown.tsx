"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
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
import { useProfileMode, type ProfileMode } from "@/components/layout/ProfileMode";
import { MagneticButton } from "@/components/ui/MagneticLink";

interface MenuLink {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface Menu {
  badge: { label: string; className: string } | null;
  avatarClass: string;
  headerClass: string;
  /** Links for the current role. */
  roleLinks: MenuLink[];
  accountLinks: MenuLink[];
}

const ACCOUNT_LINKS: MenuLink[] = [
  { href: "/profile", label: "User Data", icon: User },
  { href: "/profile/settings", label: "Settings", icon: Settings },
  { href: "/profile/legals", label: "Legals", icon: Scale },
];
const LEADERBOARD_LINK: MenuLink = { href: "/leaderboard", label: "Leaderboard", icon: Trophy };

const MENUS: Record<ProfileMode, Menu> = {
  neutral: {
    badge: null,
    avatarClass: "bg-[#0A0A0A] text-white",
    headerClass: "bg-[#0A0A0A]/[0.03]",
    roleLinks: [],
    accountLinks: [...ACCOUNT_LINKS, LEADERBOARD_LINK],
  },
  buyer: {
    badge: { label: "Buyer", className: "bg-[#00AEEF]" },
    avatarClass: "bg-[#00AEEF] text-[#0A0A0A]",
    headerClass: "bg-[#00AEEF]/10",
    roleLinks: [
      { href: "/buyer", label: "Buyer Hub", icon: LayoutDashboard },
      { href: "/buyer/post-job", label: "Post a Task", icon: PlusCircle },
      { href: "/client/settings/billing", label: "Payment & Billing", icon: CreditCard },
    ],
    accountLinks: [
      ...ACCOUNT_LINKS,
      { href: "/expert", label: "Switch to Expert", icon: ArrowLeftRight },
    ],
  },
  expert: {
    badge: { label: "Expert", className: "bg-[#FFF200]" },
    avatarClass: "bg-[#FFF200] text-[#0A0A0A]",
    headerClass: "bg-[#FFF200]/25",
    roleLinks: [
      { href: "/expert", label: "Expert Radar", icon: Radar },
      { href: "/profile/score", label: "My Score", icon: Award },
      { href: "/profile/payout", label: "Payout", icon: Wallet },
      LEADERBOARD_LINK,
    ],
    accountLinks: [
      ...ACCOUNT_LINKS,
      { href: "/buyer", label: "Switch to Buyer", icon: ArrowLeftRight },
    ],
  },
};

export function ProfileDropdown() {
  const { user, logout } = useAuth();
  const mode = useProfileMode();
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

  const menu = MENUS[mode];

  const renderLink = ({ href, label, icon: Icon }: MenuLink) => (
    <Link
      key={href}
      href={href}
      onClick={() => setOpen(false)}
      className="flex items-center gap-2.5 px-3 py-2 rounded-input text-xs font-semibold text-[#0A0A0A] hover:bg-[#FFF200]/35 transition-colors"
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
          className={`w-7 h-7 rounded-full border border-[#0A0A0A] flex items-center justify-center text-xs font-bold ${menu.avatarClass}`}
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
        <div className="absolute right-0 mt-2.5 w-64 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-card bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] z-50 animate-fade-up">
          <div className={`px-4 py-3 border-b border-[#0A0A0A]/15 ${menu.headerClass}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#0A0A0A] truncate">
                {user.fullName || `@${user.username}`}
              </p>
              {menu.badge && (
                <span
                  className={`px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] text-[11px] font-bold uppercase tracking-wider shrink-0 ${menu.badge.className}`}
                >
                  {menu.badge.label}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#0A0A0A]/70 truncate mt-0.5">{user.email}</p>
          </div>

          {menu.roleLinks.length > 0 && (
            <div className="p-1.5 space-y-0.5 border-b border-[#0A0A0A]/15">
              {menu.roleLinks.map(renderLink)}
            </div>
          )}
          <div className="p-1.5 space-y-0.5">{menu.accountLinks.map(renderLink)}</div>

          <div className="p-1.5 border-t border-[#0A0A0A]/15">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-input text-xs font-bold text-[#EC008C] hover:bg-[#EC008C]/10 transition-colors cursor-pointer"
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
