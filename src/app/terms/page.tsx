import { Scale } from "lucide-react";

const SECTIONS = [
  {
    id: "overview",
    title: "1. Platform Overview",
    body: "Humynity connects Buyers with verified human Experts for scoped task execution inside a dedicated shared workspace. Prices are shown in Indian Rupees (₹).",
  },
  {
    id: "escrow",
    title: "2. Protected Escrow & Payments (INR)",
    body: "When a Buyer posts a task, the full amount is authorized through Razorpay and held in protected escrow. It is released to the Expert once the Buyer approves the delivery. The Buyer sees the total before paying.",
  },
  {
    id: "confidentiality",
    title: "3. Workplace Confidentiality & IP",
    body: "Work shared inside a matched workspace, including briefs, files, and links, is strictly confidential between the assigned Buyer and Expert. Upon escrow release, full rights to delivered work transfer to the Buyer unless explicitly agreed otherwise.",
  },
  {
    id: "privacy",
    title: "4. Privacy & Data Handling",
    body: "Your legal name, email, and phone number stay private; other members see only your username. Account and task data is stored with Supabase, payments and payouts are processed by Razorpay, and task details may be processed by an AI service to match you with a suitable Expert. You can permanently delete your account from your profile page.",
  },
  {
    id: "conduct",
    title: "5. Specialist Conduct & Quality Standards",
    body: "Experts must complete onboarding accurately, respond promptly to accepted radar matches, and deliver original human-reviewed work. Repeated cancellations or missed SLAs may lower a specialist's standing and radar priority.",
  },
];

export default function TermsPage() {
  return (
    <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-3 border-b border-[#0A0A0A] pb-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-pill bg-[#00AEEF]/20 border border-[#0A0A0A] text-[11px] font-bold uppercase tracking-wider">
            <Scale className="w-3 h-3" />
            Terms
          </span>
          <span className="text-xs font-mono text-[#0A0A0A]/60">Updated Dec 2026</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0A0A0A]">
          Terms &amp; Conditions
        </h1>
        <p className="text-sm text-[#0A0A0A]/70">
          The terms that apply when you post or complete tasks on Humynity.
        </p>
      </div>

      <div className="space-y-6">
        {SECTIONS.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-2 scroll-mt-24"
          >
            <h2 className="font-serif text-xl font-bold text-[#0A0A0A]">
              {section.title}
            </h2>
            <p className="text-sm text-[#0A0A0A]/75 leading-relaxed">
              {section.body}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
