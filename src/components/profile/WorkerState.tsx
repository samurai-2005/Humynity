import Link from "next/link";

export function LoadingCard({ label }: { label: string }) {
  return (
    <div role="status" className="py-16 flex flex-col items-center gap-3 text-xs text-[#0A0A0A]/65">
      <div className="w-7 h-7 border-2 border-[#00AEEF] border-t-transparent rounded-full animate-spin" />
      {label}
    </div>
  );
}

export function ErrorCard({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="p-6 rounded-panel border-[1.5px] border-[#EC008C] bg-[#EC008C]/10 text-sm font-semibold text-[#EC008C]"
    >
      {message}
    </div>
  );
}

export function NotExpertCard({ description }: { description: string }) {
  return (
    <div className="p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] text-center space-y-4">
      <h2 className="font-serif text-2xl font-bold">Become an expert first</h2>
      <p className="text-sm text-[#0A0A0A]/70 max-w-md mx-auto">{description}</p>
      <Link
        href="/expert/onboarding"
        className="btn-tactile inline-flex items-center h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold shadow-[0_2px_0_#0A0A0A]"
      >
        Start onboarding
      </Link>
    </div>
  );
}
