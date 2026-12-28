# Humynity Project Rules (Mandatory for All Edits)

## 1. Stack & Routing Constraints
- Framework: Next.js 16.3.8 (App Router), React, TypeScript, Tailwind CSS.
- NEVER use `react-router-dom`, `BrowserRouter`, `useNavigate`, or Vite-specific imports (`import.meta.env`).
- Always use `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`), `next/link`, and `process.env.NEXT_PUBLIC_*`.
- Add `"use client";` at the top of any component or page using React hooks (`useState`, `useEffect`, `useRef`) or browser APIs.

## 2. Protected Backend Paths (DO NOT MODIFY OR DELETE)
- `src/app/api/**` (all backend API endpoints, including `/api/dispatch` and `/api/escrow/*`)
- `src/lib/matching-engine.ts`
- `src/lib/supabase/**`
- `scripts/**`
- `.env.local` and `next.config.ts`

## 3. Allowed Frontend Merge Targets
- `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`
- `src/app/(auth)/**`, `src/app/client/**`, `src/app/worker/**`, `src/app/workspace/**`, `src/app/leaderboard/**`, `src/app/profile/**`, `src/app/dashboard/**`, `src/app/community/**`
- `src/app/terms/**`, `src/app/buyer/**`, `src/app/expert/**`, `src/app/workplace/**`
- `src/lib/types/**`, `src/lib/constants/**`
- `src/components/**` and `public/**`

## 4. Exact Production Supabase Columns (Never Invent Column Names)
- `public.workers`: `worker_id`, `categories`, `skills`, `rating_avg`, `tasks_completed`, `is_online`, `capacity`, `standing`, `test_score`, `pan_number`, `is_pan_verified`, `payout_method`, `razorpay_contact_id`, `razorpay_fund_account_id`, `account_holder_name`, `masked_account_number`, `ifsc_code`, `upi_id`, `terms_accepted`, `terms_accepted_at`, `tier`
- `public.gigs`: `id`, `poster_id`, `worker_id`, `title`, `description`, `primary_category`, `required_skills`, `time_limit_hours`, `base_budget`, `platform_fee`, `total_escrow`, `razorpay_order_id`, `razorpay_payment_id`, `status`, `lifecycle_state`, `candidate_worker_id`, `dispatch_expires_at`, `match_score`, `declined_worker_ids`, `search_started_at`, `dispatch_round`

## 5. Mandatory Post-Edit Checks
After every batch of file edits:
1. Run `git diff --name-only` to verify ZERO files inside `src/app/api/`, `src/lib/supabase/`, or `src/lib/matching-engine.ts` were touched.
2. Run `npx tsc --noEmit` and fix all TypeScript errors before finishing.
3. End your response with a concise summary of: (a) files created/updated, (b) new npm dependencies needed, and (c) exact `fetch("/api/...")` routes and JSON payloads used.