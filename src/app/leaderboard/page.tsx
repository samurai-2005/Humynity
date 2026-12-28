"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Star, Trophy } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { getInitials, parseRating } from "@/components/ui/format";
import { WORK_AREAS } from "@/lib/constants/categories";
import { createClient } from "@/lib/supabase/client";
import type { LeaderboardRow } from "@/lib/types";

const MAX_ENTRIES = 50;

interface Entry {
  id: string;
  username: string;
  categories: string[];
  tier: string;
  rating: number | null;
  tasksCompleted: number;
}

function toList(value: LeaderboardRow["categories"]): string[] {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [value];
  } catch {
    return [value];
  }
}

export default function LeaderboardPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const supabase = useMemo(() => createClient(), []);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [selectedCategory, setSelectedCategory] = useState("All");

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    const load = async () => {
      const { data, error } = await supabase
        .from("workers")
        .select("worker_id, categories, tier, rating_avg, tasks_completed")
        .eq("terms_accepted", true)
        .gt("tasks_completed", 0)
        .order("rating_avg", { ascending: false, nullsFirst: false })
        .order("tasks_completed", { ascending: false })
        .limit(MAX_ENTRIES);
      if (error) throw error;

      const rows = (data ?? []) as LeaderboardRow[];
      // Row-level security may expose only the viewer's own row. That is not a ranking.
      const hasOthers = rows.some((row) => row.worker_id !== userId);
      const usernames = new Map<string, string>();
      if (hasOthers) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, username")
          .in("id", rows.map((row) => row.worker_id));
        for (const profile of profiles ?? []) {
          if (profile.username) usernames.set(profile.id, profile.username);
        }
      }
      if (!isMounted) return;

      setEntries(
        hasOthers
          ? rows.map((row) => ({
              id: row.worker_id,
              username: usernames.get(row.worker_id) ?? "",
              categories: toList(row.categories),
              tier: row.tier || "T1",
              rating: parseRating(row.rating_avg),
              tasksCompleted: row.tasks_completed ?? 0,
            }))
          : []
      );
      setState("ready");
    };

    load().catch((err) => {
      console.error("[Leaderboard] Load error:", err);
      if (isMounted) setState("error");
    });

    return () => {
      isMounted = false;
    };
  }, [supabase, userId]);

  const visible =
    selectedCategory === "All"
      ? entries
      : entries.filter((entry) => entry.categories.includes(selectedCategory));

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#0A0A0A] pb-6">
        <div className="space-y-2">
          <h1 className="font-serif text-3xl sm:text-4xl font-bold flex items-center gap-3">
            <Trophy className="w-7 h-7" />
            Expert Leaderboard
          </h1>
          <p className="text-sm text-[#0A0A0A]/70 max-w-xl">
            Verified experts ranked by average rating, then by completed tasks.
          </p>
        </div>
        <Link
          href="/client/post-job"
          className="btn-tactile inline-flex items-center justify-center h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-xs font-bold shadow-[0_3px_0_#0A0A0A] shrink-0"
        >
          Post a Task →
        </Link>
      </div>

      {state === "loading" && <LoadingCard label="Loading rankings..." />}
      {state === "error" && (
        <ErrorCard message="We couldn't load the leaderboard. Please refresh the page." />
      )}
      {state === "ready" && entries.length === 0 && (
        <div className="p-10 rounded-panel border-[1.5px] border-[#0A0A0A] text-center space-y-2">
          <h2 className="font-serif text-xl font-bold">No rankings yet</h2>
          <p className="text-sm text-[#0A0A0A]/70">
            Experts appear here as completed tasks and ratings come in.
          </p>
        </div>
      )}

      {state === "ready" && entries.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {["All", ...WORK_AREAS.map((area) => area.label)].map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={selectedCategory === category}
                onClick={() => setSelectedCategory(category)}
                className={`h-9 px-3.5 rounded-pill border-[1.5px] text-xs font-bold cursor-pointer ${
                  selectedCategory === category
                    ? "bg-[#0A0A0A] border-[#0A0A0A] text-white"
                    : "bg-white border-[#0A0A0A]/25 text-[#0A0A0A]/80 hover:border-[#0A0A0A]"
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {visible.slice(0, 3).map((entry, idx) => (
              <div
                key={entry.id}
                className={`p-6 rounded-panel border-[1.5px] border-[#0A0A0A] space-y-4 ${
                  idx === 0
                    ? "bg-[#FFF200] shadow-[0_5px_0_#0A0A0A]"
                    : idx === 1
                    ? "bg-[#00AEEF]/15"
                    : "bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-12 h-12 shrink-0 rounded-full border-[1.5px] border-[#0A0A0A] bg-white flex items-center justify-center font-bold">
                      {getInitials(entry.username || "Expert")}
                    </span>
                    <h2 className="font-mono text-sm font-bold truncate">
                      {entry.username ? `@${entry.username}` : "Expert"}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-pill border border-[#0A0A0A] bg-white text-xs font-bold font-mono">
                    <Award className="w-3.5 h-3.5 text-[#EC008C]" />#{idx + 1}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#0A0A0A]/80">
                  {entry.categories.join(", ") || "General"}
                </p>
                <p className="flex items-center gap-4 pt-3 border-t border-[#0A0A0A]/15 font-mono text-xs font-bold">
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-[#0A0A0A]" />
                    {entry.rating ? entry.rating.toFixed(2) : "New"}
                  </span>
                  <span>{entry.tasksCompleted} tasks</span>
                  <span>{entry.tier}</span>
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-panel bg-white border-[1.5px] border-[#0A0A0A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A0A0A]/5 border-b border-[#0A0A0A]/15 text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5 font-bold">Rank</th>
                  <th className="px-5 py-3.5 font-bold">Expert</th>
                  <th className="px-5 py-3.5 font-bold">Categories</th>
                  <th className="px-5 py-3.5 font-bold">Tier</th>
                  <th className="px-5 py-3.5 font-bold text-right">Rating</th>
                  <th className="px-5 py-3.5 font-bold text-right">Tasks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0A0A0A]/10">
                {visible.map((entry, idx) => (
                  <tr key={entry.id} className={entry.id === userId ? "bg-[#FFF200]/25" : ""}>
                    <td className="px-5 py-4 font-mono font-bold">#{idx + 1}</td>
                    <td className="px-5 py-4 font-mono font-bold">
                      {entry.username ? `@${entry.username}` : "Expert"}
                      {entry.id === userId && " (you)"}
                    </td>
                    <td className="px-5 py-4">{entry.categories.join(", ") || "General"}</td>
                    <td className="px-5 py-4 font-mono">{entry.tier}</td>
                    <td className="px-5 py-4 font-mono font-bold text-right">
                      {entry.rating ? entry.rating.toFixed(2) : "New"}
                    </td>
                    <td className="px-5 py-4 font-mono font-bold text-right">
                      {entry.tasksCompleted}
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#0A0A0A]/65">
                      No ranked experts in {selectedCategory} yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
