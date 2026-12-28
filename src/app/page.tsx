"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { WorkAreasSection } from "@/components/home/WorkAreasSection";
import { useAuth } from "@/components/auth/AuthProvider";
import { getCreateTaskHref, WORK_AREAS } from "@/lib/constants/categories";

const POPULAR_COUNT = 6;

export default function Home() {
  const { user, isExpert } = useAuth();
  const [showMoreCategories, setShowMoreCategories] = useState(false);
  const expertHref = isExpert ? "/worker/dashboard" : "/worker/onboarding";

  return (
    <div className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-20 flex flex-col items-center text-center">
      {/* Pill Tag */}
      <div
        data-interactive="chip"
        data-accent="yellow"
        className="hover-chip inline-flex items-center gap-2 px-4 py-1.5 rounded-pill bg-[#FFF200] border border-[#0A0A0A] text-[#0A0A0A] text-sm font-brand-serif font-bold tracking-[-0.01em] mb-8 shadow-[0_2px_0_#0A0A0A]"
      >
        <span className="w-2 h-2 rounded-full bg-[#EC008C] animate-pulse shrink-0" />
        Hum hai na.
      </div>

      {/* Hero Title */}
      <div className="animate-fade-up max-w-3xl mb-6 space-y-2.5 sm:space-y-3">
        <h1
          className="text-6xl sm:text-7xl md:text-[5.25rem] font-normal tracking-[-0.02em] text-[#0A0A0A] leading-[1.03]"
          style={{ fontFamily: "var(--font-hero-serif), Georgia, serif" }}
        >
          <span className="inline-block -rotate-[14deg] origin-center">O</span>ne task.
          <br />
          The right expert.
        </h1>
        <p className="font-sans text-xl sm:text-2xl md:text-[28px] font-medium text-[#0A0A0A]/75 leading-[1.35] tracking-[-0.01em]">
          Relax while a{" "}
          <span
            data-interactive="word"
            data-accent="yellow"
            className="hover-word font-serif italic text-2xl sm:text-3xl md:text-[34px] font-bold text-[#0A0A0A] underline decoration-[#FFF200] decoration-[3.5px] underline-offset-[6px]"
          >
            verified human
          </span>{" "}
          handles it.
        </p>
      </div>

      {/* Subtitle */}
      <p className="font-sans text-[15px] sm:text-base leading-[1.65] [word-spacing:0.12em] text-[#0A0A0A]/75 max-w-[56ch] mb-10">
        Bring a piece of work, or bring the know-how to do it. Humynity matches one task with one expert who can deliver it. No bidding.
      </p>

      {/* Active Session Banner */}
      {user && (
        <div className="mb-8 w-full max-w-xl px-4 py-3 rounded-[16px] border-[1.5px] border-[#0A0A0A] bg-[#00AEEF]/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-[#00AEEF] shrink-0" />
            <span>
              Signed in as <strong>@{user.username}</strong>
            </span>
          </div>
          <Link
            href={isExpert ? "/worker/dashboard" : "/dashboard"}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0A0A0A] underline decoration-[#00AEEF] decoration-2 underline-offset-4"
          >
            {isExpert ? "Go to Expert Dashboard" : "Go to My Tasks"}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Dual Role CTAs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-xl mb-16">
        <Link
          href="/client/post-job"
          data-interactive="card"
          data-reveal="true"
          className="card-elevate card-role-solid p-6 bg-[#0095FF] text-white border-[1.5px] border-[#09090B] rounded-panel text-left hover:bg-[#0086E6] flex flex-col justify-between cursor-pointer"
        >
          <div>
            <span className="text-xs font-bold text-[#FFF200] uppercase tracking-wider block mb-1">
              For Buyers
            </span>
            <h2 className="text-xl font-bold text-white mb-1.5">
              Find the human you need →
            </h2>
            <p className="text-xs text-white/90 leading-relaxed">
              Pick a category, post requirements, pay securely in ₹, and match with an expert in minutes.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-white/25 flex items-center justify-between text-xs font-semibold text-white">
            <span>Post a Task Now</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>

        <Link
          href={expertHref}
          data-interactive="card"
          data-accent="yellow"
          data-reveal="true"
          className="card-elevate card-role-solid p-6 bg-[#FFF200] text-[#0A0A0A] border-[1.5px] border-[#09090B] rounded-panel text-left hover:bg-[#F5E700] flex flex-col justify-between cursor-pointer"
        >
          <div>
            <span className="text-xs font-bold text-[#0086E6] uppercase tracking-wider block mb-1">
              For Experts
            </span>
            <h2 className="text-xl font-bold text-[#0A0A0A] mb-1.5">
              Let us find you tasks →
            </h2>
            <p className="text-xs text-[#0A0A0A]/80 leading-relaxed">
              Receive live, exclusive task alerts matching your skills with transparent INR payouts.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-[#0A0A0A]/20 flex items-center justify-between text-xs font-semibold text-[#0A0A0A]">
            <span>{isExpert ? "Open Expert Radar" : "Activate Specialist Radar"}</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>
      </div>

      {/* Areas of work */}
      <WorkAreasSection />

      {/* Popular Categories (only visible when logged in) */}
      {user && (
        <section className="w-full pt-12 border-t border-[#0A0A0A] text-left">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#00AEEF] block mb-1">
                Popular Categories
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0A0A0A]">
                Pick a lane. Get matched fast.
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {WORK_AREAS.slice(0, showMoreCategories ? undefined : POPULAR_COUNT).map((category) => (
              <Link
                key={category.slug}
                href={getCreateTaskHref(category)}
                className="p-5 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] text-left flex flex-col justify-between gap-4 cursor-pointer hover:bg-[#FFF200]/10 transition-colors"
              >
                <div className="space-y-2">
                  <span
                    aria-hidden="true"
                    className={`block w-8 h-2 rounded-pill border border-[#0A0A0A] ${
                      category.accent === "yellow"
                        ? "bg-[#FFF200]"
                        : category.accent === "magenta"
                        ? "bg-[#EC008C]"
                        : "bg-[#00AEEF]"
                    }`}
                  />
                  <h3 className="font-serif text-lg font-bold text-[#0A0A0A]">
                    {category.label}
                  </h3>
                  <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">
                    {category.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#0A0A0A]/10 flex items-center justify-between text-xs font-bold">
                  <span className="font-mono text-[#0A0A0A]">Tasks from ₹500</span>
                  <span className="text-[#0086E6]">Select →</span>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-6 mb-16 flex justify-center">
            <button
              type="button"
              onClick={() => setShowMoreCategories((prev) => !prev)}
              aria-expanded={showMoreCategories}
              className="inline-flex items-center gap-2 h-10 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white hover:bg-[#FFF200]/35 text-xs font-bold text-[#0A0A0A] cursor-pointer transition-colors"
            >
              <span>{showMoreCategories ? "Show less" : "More"}</span>
              {showMoreCategories ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </section>
      )}

      {/* 3-Step How It Works */}
      <section
        id="how-it-works"
        className="w-full pt-12 border-t border-[#0A0A0A] scroll-mt-24"
      >
        <h2 className="text-xs font-bold uppercase tracking-widest text-[#0A0A0A]/70 mb-10">
          How <HumynityWordmark showDot={false} /> Works
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          <div
            data-interactive="card"
            data-reveal="true"
            className="card-elevate p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-3"
          >
            <div className="w-9 h-9 rounded-full bg-[#0A0A0A] text-white flex items-center justify-center font-bold font-mono text-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <h3 className="font-serif font-bold text-lg">1. Define your task</h3>
            <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">
              Choose a category, share concise deliverables, set your INR budget, and lock protected checkout.
            </p>
          </div>

          <div
            data-interactive="card"
            data-reveal="true"
            className="card-elevate p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-3"
          >
            <div className="w-9 h-9 rounded-full bg-[#00AEEF] border border-[#0A0A0A] text-[#0A0A0A] flex items-center justify-center font-bold text-xs">
              <Zap className="w-4 h-4" />
            </div>
            <h3 className="font-serif font-bold text-lg">2. Instant Radar Match</h3>
            <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">
              Our radar pings verified specialists in your lane. Once accepted, both sides jump into one shared workplace.
            </p>
          </div>

          <div
            data-interactive="card"
            data-accent="yellow"
            data-reveal="true"
            className="card-elevate p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-3"
          >
            <div className="w-9 h-9 rounded-full bg-[#FFF200] border border-[#0A0A0A] text-[#0A0A0A] flex items-center justify-center font-bold text-xs">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="font-serif font-bold text-lg">3. Collaborate &amp; Release</h3>
            <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">
              Review the delivery in your shared workspace. Request changes if needed, and release escrow only when you are happy.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
