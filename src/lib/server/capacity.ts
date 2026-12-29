import "server-only";
import { supabaseAdmin } from "@/lib/server/auth";

/**
 * Sets capacity from the specialist's real workload: 0 while any task is in progress, otherwise 1.
 * Writing a fixed 1 would free the slot of someone who still has another task locked.
 */
export async function syncWorkerCapacity(workerId: string | null | undefined): Promise<void> {
  if (!workerId) return;
  const { count, error } = await supabaseAdmin
    .from("gigs")
    .select("id", { count: "exact", head: true })
    .eq("worker_id", workerId)
    .eq("status", "locked");
  if (error || count === null) {
    console.error(`[Capacity] Could not count tasks for ${workerId}:`, error);
    return;
  }
  const { error: updateErr } = await supabaseAdmin
    .from("workers")
    .update({ capacity: count > 0 ? 0 : 1 })
    .eq("worker_id", workerId);
  if (updateErr) console.error(`[Capacity] Could not update ${workerId}:`, updateErr);
}
