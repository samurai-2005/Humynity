"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { createClient } from "@/lib/supabase/client";

/** Payout settings need an onboarded specialist. */
export default function WorkerSettingsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<"checking" | "ready" | "error">("checking");

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    supabase
      .from("workers")
      .select("terms_accepted")
      .eq("worker_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) setState("error");
        else if (data?.terms_accepted) setState("ready");
        else router.replace("/expert/onboarding");
      });
    return () => {
      isMounted = false;
    };
  }, [router, supabase, userId]);

  if (state === "error") {
    return <ErrorCard message="We couldn't check your expert profile. Please refresh the page." />;
  }
  if (state === "checking") return <LoadingCard label="Checking your expert profile..." />;
  return <>{children}</>;
}
