"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, ChevronUp, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { CategoryCard } from "@/components/home/CategoryCard";
import { useAuth } from "@/components/auth/AuthProvider";
import { WORK_AREAS } from "@/lib/constants/categories";

const POPULAR_COUNT = 6;

const STEPS = [
  {
    icon: Sparkles,
    iconClass: "bg-[#0A0A0A] text-white",
    title: "1. Define your task",
    body: "Choose a category, share concise deliverables, set your INR budget, and lock protected checkout.",
  },
  {
    icon: Zap,
    iconClass: "bg-[#00AEEF]",
    title: "2. Instant radar match",
    body: "Our radar pings verified experts in your lane. Once one accepts, you both jump into a shared workplace.",
  },
  {
    icon: ShieldCheck,
    iconClass: "bg-[#FFF200]",
    title: "3. Collaborate and release",
    body: "Review the delivery in your shared workplace. Request changes if needed, and release escrow only when you're happy.",
  },
];

export default function Home() {
  const { user, isExpert } = useAuth();
  const [showMoreCategories, setShowMoreCategories] = useState(false);

  // Both cards share one layout, so their type and spacing can't drift apart.
  const roleCards = [
    {
      href: "/buyer",
      eyebrow: "For Buyers",
      title: "Find the human you need",
      body: "Pick a category, post requirements, pay securely in ₹, and match with an expert in minutes.",
      cta: "Post a task now",
      className: "bg-[#00AEEF] hover:bg-[#1FBAF2]",
    },
    {
      href: "/expert",
      eyebrow: "For Experts",
      title: "Let us find you tasks",
      body: "Receive live, exclusive task alerts matching your skills with transparent INR payouts.",
      cta: isExpert ? "Open Expert Radar" : "Become an expert",
      className: "bg-[#FFF200] hover:bg-[#F5E700]",
    },
  ];

  return (
    <div className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-20 flex flex-col items-center text-center">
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
          style={{ fontFamily: "var(--font-hero-serif-ext), var(--font-hero-serif), Georgia, serif" }}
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full max-w-3xl">
        {roleCards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            data-interactive="card"
            data-reveal="true"
            className={`card-elevate card-role-solid p-6 sm:p-7 border-[1.5px] border-[#0A0A0A] rounded-panel text-left text-[#0A0A0A] flex flex-col justify-between gap-6 ${card.className}`}
          >
            <div className="space-y-2">
              <span className="block text-xs font-bold">{card.eyebrow}</span>
              <h2 className="font-serif text-2xl font-bold leading-tight">{card.title}</h2>
              <p className="text-sm leading-relaxed text-[#0A0A0A]/80">{card.body}</p>
            </div>
            <div className="pt-4 border-t border-[#0A0A0A]/25 flex items-center justify-between text-sm font-bold">
              {card.cta}
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        ))}
      </div>

      {/* Popular Categories (only visible when logged in) */}
      {user && (
        <section aria-labelledby="popular-categories" className="w-full mt-16 pt-12 border-t border-[#0A0A0A] text-left">
          <h2 id="popular-categories" className="font-serif text-2xl sm:text-3xl font-bold mb-8">
            Pick a lane. Get matched fast.
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {WORK_AREAS.slice(0, showMoreCategories ? undefined : POPULAR_COUNT).map((area) => (
              <CategoryCard key={area.slug} area={area} meta="Tasks from ₹500" />
            ))}
          </div>

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setShowMoreCategories((prev) => !prev)}
              aria-expanded={showMoreCategories}
              className="inline-flex items-center gap-2 h-10 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white hover:bg-[#FFF200]/35 text-xs font-bold text-[#0A0A0A] cursor-pointer transition-colors"
            >
              <span>{showMoreCategories ? "Show fewer" : "Show all categories"}</span>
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
      <section id="how-it-works" className="w-full mt-16 pt-12 border-t border-[#0A0A0A] scroll-mt-24 text-left">
        <h2 className="font-serif text-2xl sm:text-3xl font-bold mb-8">
          How <HumynityWordmark showDot={false} /> works
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STEPS.map(({ icon: Icon, iconClass, title, body }) => (
            <div
              key={title}
              data-interactive="card"
              data-reveal="true"
              className="card-elevate p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-3"
            >
              <div className={`w-10 h-10 rounded-full border border-[#0A0A0A] flex items-center justify-center ${iconClass}`}>
                <Icon className="w-4 h-4" />
              </div>
              <h3 className="font-serif font-bold text-lg">{title}</h3>
              <p className="text-xs text-[#0A0A0A]/70 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
