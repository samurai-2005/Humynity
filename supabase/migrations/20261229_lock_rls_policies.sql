-- Humynity: lock down gigs, profiles and workers, and add the columns the hardened API needs.
--
-- Apply in the Supabase SQL Editor at the same time as the matching app code is deployed:
-- older frontend code writes to public.workers directly, which this migration blocks.
-- It runs in one transaction, so an error leaves the database unchanged. It is safe to re-run.
--
-- BEFORE RUNNING, keep a copy of the policies it replaces:
--   select * from pg_policies
--   where schemaname = 'public' and tablename in ('gigs', 'profiles', 'workers');

begin;

-- ---------------------------------------------------------------------------
-- 1. Columns, statuses and tables used by the API
-- ---------------------------------------------------------------------------

alter table public.gigs
  add column if not exists payout_id text,
  add column if not exists payout_status text,
  add column if not exists payout_error text;

-- Replace any CHECK on gigs.status or gigs.lifecycle_state, so 'pending_payment' is accepted.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.gigs'::regclass
      and con.contype = 'c'
      and exists (
        select 1
        from pg_attribute a
        where a.attrelid = con.conrelid
          and a.attnum = any (con.conkey)
          and a.attname in ('status', 'lifecycle_state')
      )
  loop
    raise notice 'Dropping CHECK constraint % on public.gigs', c.conname;
    execute format('alter table public.gigs drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.gigs
  add constraint gigs_status_check check (
    status in ('pending_payment', 'searching', 'unmatched', 'locked', 'delivered', 'rated', 'cancelled')
  );

-- Skill tests are issued and graded by the server. The correct answers live here, so no browser
-- role gets any access to this table.
create table if not exists public.skill_test_attempts (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references auth.users (id) on delete cascade,
  domains text[] not null,
  questions jsonb not null,
  result jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz
);
create index if not exists skill_test_attempts_worker_idx on public.skill_test_attempts (worker_id);

alter table public.skill_test_attempts enable row level security;
revoke all on table public.skill_test_attempts from public, anon, authenticated;
grant all on table public.skill_test_attempts to service_role;

-- ---------------------------------------------------------------------------
-- 2. Reset policies and grants
-- ---------------------------------------------------------------------------

-- Permissive policies are OR-ed together, so one forgotten "allow all" policy would undo this file.
do $$
declare
  p record;
begin
  for p in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public' and tablename in ('gigs', 'profiles', 'workers')
  loop
    raise notice 'Dropping policy "%" on public.%', p.policyname, p.tablename;
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end
$$;

alter table public.gigs enable row level security;
alter table public.profiles enable row level security;
alter table public.workers enable row level security;

revoke all on table public.gigs, public.profiles, public.workers from public, anon, authenticated;
grant all on table public.gigs, public.profiles, public.workers to service_role;

-- ---------------------------------------------------------------------------
-- 3. gigs: participants read, only the API writes
-- ---------------------------------------------------------------------------

grant select on table public.gigs to authenticated;

create policy gigs_select_participants on public.gigs
  for select to authenticated
  using (
    (select auth.uid()) = poster_id
    or (select auth.uid()) = worker_id
    or ((select auth.uid()) = candidate_worker_id and status = 'searching')
  );

-- ---------------------------------------------------------------------------
-- 4. profiles: usernames are public to members, each member edits only their own
-- ---------------------------------------------------------------------------

-- Column grants keep profiles.role out of reach of the browser.
grant select (id, username, created_at) on table public.profiles to authenticated;
grant insert (id, username) on table public.profiles to authenticated;
grant update (username) on table public.profiles to authenticated;

create policy profiles_select_members on public.profiles
  for select to authenticated using (true);
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Signup calls this before the visitor has an account. It must read profiles as its owner, because
-- anon no longer can. Otherwise every username would look free, or the check would fail.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'check_username_available'
  loop
    execute format('alter function %s security definer set search_path = public, pg_temp', f.signature);
    execute format('grant execute on function %s to anon, authenticated', f.signature);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- 5. workers: public stats for members, private KYC data for the owner only
-- ---------------------------------------------------------------------------

-- Every signed-in member can select rows (leaderboard, workplace), but pan_number, upi_id, ifsc_code,
-- account_holder_name, masked_account_number and the Razorpay ids are left out on purpose.
-- Owners read those through get_my_worker() below.
grant select (
  worker_id, categories, skills, rating_avg, tasks_completed, is_online, capacity, standing,
  test_score, is_pan_verified, terms_accepted, terms_accepted_at, tier
) on table public.workers to authenticated;

-- The radar switch is the only thing the browser still writes. Inserts go through /api/worker/onboard.
grant update (is_online) on table public.workers to authenticated;

create policy workers_select_members on public.workers
  for select to authenticated using (true);
create policy workers_update_own on public.workers
  for update to authenticated
  using ((select auth.uid()) = worker_id) with check ((select auth.uid()) = worker_id);

create or replace function public.get_my_worker()
returns setof public.workers
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from public.workers where worker_id = (select auth.uid());
$$;
revoke all on function public.get_my_worker() from public, anon;
grant execute on function public.get_my_worker() to authenticated, service_role;

-- Second layer behind the column grants, in case a broader grant is added later.
-- Current PostgREST only sets request.jwt.claims (JSON). The older request.jwt.claim.role is NULL
-- there, so checking that one alone would never block anything. Both are read.
create or replace function public.protect_worker_privileged_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  jwt_role text := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  );
begin
  if jwt_role in ('authenticated', 'anon') and (
    new.is_pan_verified is distinct from old.is_pan_verified
    or new.pan_number is distinct from old.pan_number
    or new.razorpay_contact_id is distinct from old.razorpay_contact_id
    or new.razorpay_fund_account_id is distinct from old.razorpay_fund_account_id
    or new.test_score is distinct from old.test_score
    or new.tier is distinct from old.tier
    or new.standing is distinct from old.standing
    or new.tasks_completed is distinct from old.tasks_completed
    or new.rating_avg is distinct from old.rating_avg
    or new.capacity is distinct from old.capacity
  ) then
    raise exception 'Privileged worker columns can only be changed by the server'
      using errcode = '42501';
  end if;
  return new;
end
$$;

drop trigger if exists protect_worker_privileged_columns on public.workers;
create trigger protect_worker_privileged_columns
  before update on public.workers
  for each row execute function public.protect_worker_privileged_columns();

commit;

-- Make the API see the new columns and function immediately.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 6. Run by hand, once, when switching to rzp_live_ keys (NOT part of this migration)
-- ---------------------------------------------------------------------------
-- KYC completed with test keys was never really verified, and test payout accounts don't exist in live
-- mode. This makes every specialist redo KYC:
--
-- update public.workers
-- set is_online = false, is_pan_verified = false, pan_number = null, payout_method = null,
--     razorpay_contact_id = null, razorpay_fund_account_id = null, account_holder_name = null,
--     masked_account_number = null, ifsc_code = null, upi_id = null;
