import Link from "next/link";
import { HumynityWordmark } from "@/components/HumynityWordmark";

export default function CommunityPage() {
  return (
    <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-6 animate-in fade-in">
      <div className="w-16 h-16 rounded-2xl bg-[var(--brand-blue)]/15 text-[var(--text-primary)] flex items-center justify-center text-3xl mx-auto shadow-sm">
        💬
      </div>

      <div className="space-y-2">
        <span className="px-3 py-1 rounded-pill bg-[var(--brand-blue)]/15 text-[var(--text-primary)] text-xs font-bold uppercase tracking-wider">
          Coming Soon
        </span>
        <h1 className="font-serif text-3xl font-bold tracking-tight"><HumynityWordmark showDot={false} /> Specialist Community</h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
          A peer-moderated space for domain experts to discuss technical standards, dispute resolution benchmarks, and skill enhancements.
        </p>
      </div>

      <div className="pt-4">
        <Link
          href="/buyer"
          className="inline-flex items-center h-10 px-5 rounded-pill bg-[var(--brand-blue)] text-[#0A0A0A] text-xs font-semibold hover:opacity-90 transition-opacity"
        >
          ← Return to Workspace Hub
        </Link>
      </div>
    </div>
  );
}