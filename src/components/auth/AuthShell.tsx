import Link from "next/link";
import { HumynityWordmark } from "@/components/HumynityWordmark";
import { BackButton } from "@/components/layout/BackButton";

export const authInputClass =
  "w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#0A0A0A] bg-white text-sm text-[#0A0A0A] placeholder:text-[#0A0A0A]/40 focus:border-[#00AEEF]";

export const authSubmitClass =
  "btn-tactile w-full h-11 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold uppercase tracking-wider disabled:opacity-60 cursor-pointer";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}

/** Shared page frame for /login and /signup. */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-screen w-full flex flex-col bg-white text-[#0A0A0A]">
      <header className="w-full bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center">
          <Link href="/" className="flex items-center shrink-0">
            <HumynityWordmark className="text-2xl sm:text-[26px]" />
          </Link>
        </div>
      </header>
      <BackButton maxWidthClass="max-w-6xl" />

      <main className="max-w-md w-full mx-auto flex-1 flex flex-col justify-center gap-6 px-4 pb-10 pt-2">
        <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-serif text-3xl font-bold">{title}</h1>
            <p className="text-xs text-[#0A0A0A]/70">{subtitle}</p>
          </div>
          {children}
        </div>
        <p className="text-center text-xs text-[#0A0A0A]/70">{footer}</p>
      </main>
    </div>
  );
}

export function AuthMessage({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: React.ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`p-3 rounded-[13px] border text-xs font-semibold ${
        tone === "error"
          ? "border-[#EC008C] bg-[#EC008C]/10 text-[#EC008C]"
          : "border-[#0A0A0A] bg-[#FFF200]/40 text-[#0A0A0A]"
      }`}
    >
      {children}
    </div>
  );
}
