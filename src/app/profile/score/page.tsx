"use client";

import { useEffect, useMemo, useState } from "react";
import { Award, Star } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ErrorCard, LoadingCard, NotExpertCard } from "@/components/profile/WorkerState";
import { parseRating } from "@/components/ui/format";
import { createClient } from "@/lib/supabase/client";
import type { WorkerScoreRow } from "@/lib/types";

export default function MyScorePage() {
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [worker, setWorker] = useState<WorkerScoreRow | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    const load = async () => {
      const { data, error } = await supabase
        .from("workers")
        .select(
          "rating_avg, tasks_completed, tier, standing, is_pan_verified, test_score, terms_accepted"
        )
        .eq("worker_id", userId)
        .maybeSingle();
      if (!isMounted) return;
      if (error) {
        console.error("[Score] Load error:", error);
        setState("error");
        return;
      }
      setWorker(data as WorkerScoreRow | null);
      setState("ready");
    };

    load();
    return () => {
      isMounted = false;
    };
  }, [supabase, userId]);

  if (state === "loading") return <LoadingCard label="Loading your score..." />;
  if (state === "error") {
    return <ErrorCard message="We couldn't load your score. Please refresh the page." />;
  }
  if (!worker?.terms_accepted) {
    return (
      <NotExpertCard description="Your rating, tier, and standing appear here once you finish expert onboarding." />
    );
  }

  const rating = parseRating(worker.rating_avg);
  const testScore = parseRating(worker.test_score);
  const metrics = [
    { label: "Tasks Completed", value: String(worker.tasks_completed ?? 0) },
    { label: "Tier", value: worker.tier || "T1" },
    { label: "PAN", value: worker.is_pan_verified ? "Verified" : "Pending" },
    { label: "Skill Test", value: testScore ? `${testScore}/100` : "Not taken" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="p-6 rounded-panel bg-[#00AEEF] border-[1.5px] border-[#0A0A0A] shadow-[0_5px_0_#0A0A0A] space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
            <Award className="w-4 h-4" />
            Average Rating
          </span>
          <span className="px-2.5 py-0.5 rounded-pill bg-[#FFF200] border border-[#0A0A0A] text-[10px] font-bold uppercase">
            {worker.standing || "good"} standing
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-mono text-6xl font-bold">{rating ? rating.toFixed(2) : "New"}</span>
          {rating && <span className="font-mono text-lg font-bold text-[#0A0A0A]/70">/5</span>}
        </div>

        {rating ? (
          <div className="flex items-center gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-4 h-4 text-[#0A0A0A] ${
                  n <= Math.round(rating) ? "fill-[#FFF200]" : "fill-white"
                }`}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs">Your rating appears after your first completed task.</p>
        )}
      </div>

      <div className="lg:col-span-2 grid grid-cols-2 gap-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="p-5 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] flex flex-col justify-center gap-1.5"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A]/60">
              {metric.label}
            </span>
            <span className="font-mono text-2xl font-bold">{metric.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
