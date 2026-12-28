/** Row shapes for the exact Supabase columns read by the profile and leaderboard pages. */

export interface WorkerScoreRow {
  rating_avg: number | string | null;
  tasks_completed: number | null;
  tier: string | null;
  standing: string | null;
  is_pan_verified: boolean | null;
  test_score: number | string | null;
  terms_accepted: boolean | null;
}

export interface WorkerPayoutRow {
  pan_number: string | null;
  is_pan_verified: boolean | null;
  payout_method: string | null;
  account_holder_name: string | null;
  masked_account_number: string | null;
  ifsc_code: string | null;
  upi_id: string | null;
  terms_accepted: boolean | null;
}

export interface WorkerGigRow {
  id: string;
  title: string | null;
  base_budget: number | string | null;
  status: string;
  created_at: string;
  delivered_at: string | null;
}

export interface LeaderboardRow {
  worker_id: string;
  categories: string[] | string | null;
  tier: string | null;
  rating_avg: number | string | null;
  tasks_completed: number | null;
}
