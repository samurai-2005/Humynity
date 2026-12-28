"use client";

import Link from "next/link";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { useAuth } from "@/components/auth/AuthProvider";

export function SiteFooter() {
  const { isExpert } = useAuth();
  const year = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-[#0A0A0A] bg-white mt-auto relative z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div className="space-y-3 sm:col-span-2 md:col-span-1">
            <Link href="/" className="inline-flex">
              <HumynityWordmark className="text-2xl" />
            </Link>
            <p className="text-xs text-[#0A0A0A]/70 leading-relaxed max-w-[26ch]">
              Hum hai na.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]">
              Platform
            </h3>
            <ul className="space-y-2 text-xs text-[#0A0A0A]/75">
              <li>
                <Link href="/client/post-job" className="hover:text-[#00AEEF] font-medium">
                  For Buyers
                </Link>
              </li>
              <li>
                <Link href={isExpert ? "/worker/dashboard" : "/worker/onboarding"} className="hover:text-[#00AEEF] font-medium">
                  For Experts
                </Link>
              </li>
              <li>
                <Link href="/leaderboard" className="hover:text-[#00AEEF] font-medium">
                  Leaderboard
                </Link>
              </li>
              <li>
                <Link href="/community" className="hover:text-[#00AEEF] font-medium">
                  Community
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]">
              Legal &amp; Help
            </h3>
            <ul className="space-y-2 text-xs text-[#0A0A0A]/75">
              <li>
                <Link href="/terms" className="hover:text-[#00AEEF] font-medium">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/terms#privacy" className="hover:text-[#00AEEF] font-medium">
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-[#00AEEF] font-medium">
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]">
              Follow Us
            </h3>
            <div className="flex items-center gap-4 pt-1 text-[#0A0A0A]/75">
              <a
                href="https://www.linkedin.com/company/145292050"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                title="LinkedIn"
                className="hover:text-[#00AEEF] transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
              </a>

              <a
                href="https://www.instagram.com/humynity.co"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                title="Instagram"
                className="hover:text-[#EC008C] transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>

              <a
                href="mailto:admin@humynity.co"
                aria-label="Email admin@humynity.co"
                title="admin@humynity.co"
                className="hover:text-[#00AEEF] transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#0A0A0A]/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#0A0A0A]/65">
          <p>
            &copy; {year} Humynity. Payments held in protected escrow.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-[#0A0A0A] font-semibold">
              T&amp;C
            </Link>
            <Link href="/terms#privacy" className="hover:text-[#0A0A0A] font-semibold">
              Privacy
            </Link>
            <span className="font-mono text-[#0A0A0A]/50">INR (₹)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
