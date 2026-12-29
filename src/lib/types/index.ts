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

export interface BuyerGigRow {
  id: string;
  title: string | null;
  primary_category: string | null;
  base_budget: number | string | null;
  total_escrow: number | string | null;
  status: string;
  razorpay_payment_id: string | null;
  created_at: string;
}

export interface RadarGigRow extends BuyerGigRow {
  worker_id: string | null;
  required_skills: unknown;
  candidate_worker_id: string | null;
  dispatch_expires_at: string | null;
  match_score: number | string | null;
  search_started_at: string | null;
  dispatch_round: number | null;
}

/** The live state of a specialist's `workers` row, as shown on /expert. */
export interface ExpertRow {
  is_online: boolean | null;
  is_pan_verified: boolean | null;
  razorpay_fund_account_id: string | null;
  rating_avg: number | string | null;
  tasks_completed: number | null;
  tier: string | null;
  capacity: number | null;
  terms_accepted: boolean | null;
}

export interface ExpertGigRow extends WorkerGigRow {
  primary_category: string | null;
}

export interface WorkplaceGig {
  id: string;
  poster_id: string;
  worker_id: string | null;
  title: string | null;
  description: string | null;
  primary_category: string | null;
  required_skills: unknown;
  base_budget: number | string | null;
  status: string;
  time_limit_hours: number | null;
  locked_at: string | null;
  preview_file_url: string | null;
  source_file_url: string | null;
  revision_count: number | null;
  github_url: string | null;
}
