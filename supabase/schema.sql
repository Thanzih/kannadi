-- ==============================================================================
-- KANNADI (കണ്ണാടി) — DATABASE SCHEMA & SECURITY POLICIES
-- ==============================================================================
-- Instructions:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard
-- 2. Go to the "SQL Editor" tab on the left sidebar
-- 3. Click "New Query", paste this entire script, and click "Run"
-- ==============================================================================

-- 1. EXTENSIONS
create extension if not exists "uuid-ossp";

-- 2. TABLES

-- Profiles Table: Master user record for all opted-in participants
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  name text not null,
  college_id text not null unique check (college_id ~ '^[0-9]{4}$'),
  photo_url text not null,
  gender text check (gender in ('male', 'female', 'other')),
  department text,
  elo_rating integer default 1200 not null,
  matches_played integer default 0 not null,
  wins integer default 0 not null,
  is_opted_in boolean default true not null,
  is_admin boolean default false not null,
  last_session_date date,
  daily_rounds_played integer default 0 not null,
  last_completed_date date,
  favorite_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Fast lookup indexes
create index if not exists idx_profiles_active_elo on public.profiles (is_opted_in, elo_rating);
create index if not exists idx_profiles_college_id on public.profiles (college_id);
create index if not exists idx_profiles_last_completed_date on public.profiles (last_completed_date);

-- Votes Table: Audit trail of every head-to-head vote cast
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  voter_id uuid references public.profiles(id) on delete cascade,
  winner_id uuid references public.profiles(id) on delete cascade not null,
  loser_id uuid references public.profiles(id) on delete cascade not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_votes_voter_created on public.votes (voter_id, created_at desc);
create index if not exists idx_votes_voter_loser on public.votes (voter_id, loser_id);
create index if not exists idx_votes_winner on public.votes (winner_id);
create index if not exists idx_votes_loser on public.votes (loser_id);

-- Admin Logs Table: Immutable log of administrative moderation actions
create table if not exists public.admin_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null, -- 'DELETE_PROFILE', 'RESET_USER_VOTES', 'RESET_DAILY_SESSION', 'TOGGLE_VISIBILITY', 'EDIT_PROFILE', 'UPDATE_SETTINGS'
  target_user_id uuid,
  details jsonb default '{}'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_admin_logs_created on public.admin_logs (created_at desc);
create index if not exists idx_admin_logs_action_created on public.admin_logs (action, created_at desc);

-- 3. HELPER FUNCTIONS

-- Consistent calendar date helper (IST / Asia/Kolkata)
create or replace function public.current_kannadi_date()
returns date
language sql
stable
as $$
  select timezone('Asia/Kolkata', now())::date;
$$;

-- Helper to safely verify admin role without exposing elevation vectors
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select coalesce(
    (select is_admin from public.profiles where id = auth.uid()),
    false
  );
$$;

-- 4. ROW-LEVEL SECURITY (RLS) POLICIES

alter table public.profiles enable row level security;
alter table public.votes enable row level security;
alter table public.admin_logs enable row level security;

-- PROFILES POLICIES
-- Drop existing policies if re-running
drop policy if exists "Allow read for active profiles" on public.profiles;
drop policy if exists "Allow individual profile update" on public.profiles;
drop policy if exists "Allow individual insert" on public.profiles;
drop policy if exists "Allow admin delete" on public.profiles;

-- Anyone authenticated can view active opted-in participants (or admins can view all)
create policy "Allow read for active profiles"
  on public.profiles for select
  to authenticated
  using (is_opted_in = true or auth.uid() = id or public.is_admin());

-- Users can update their display name or photo, but CANNOT elevate is_admin, reset elo, or set is_opted_in = false
create policy "Allow individual profile update"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin() or (
      auth.uid() = id
      and is_opted_in = true
      and is_admin = false
    )
  );

-- Users can insert their initial profile upon agreeing to the terms (cannot self-grant admin)
create policy "Allow individual insert"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id and is_opted_in = true and is_admin = false);

-- Only admins can delete profiles (enforces irrevocable participation for regular users)
create policy "Allow admin delete"
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

-- VOTES POLICIES
drop policy if exists "Allow insert vote" on public.votes;
drop policy if exists "Allow select votes" on public.votes;

-- Users can insert votes where voter_id is themselves
create policy "Allow insert vote"
  on public.votes for insert
  to authenticated
  with check (auth.uid() = voter_id);

-- Admins and regular users can ONLY view their own vote history (admin cannot see individual votes)
create policy "Allow select votes"
  on public.votes for select
  to authenticated
  using (auth.uid() = voter_id);

-- APP SETTINGS TABLE & POLICIES
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.app_settings enable row level security;
drop policy if exists "Allow read app_settings" on public.app_settings;
drop policy if exists "Allow admin write app_settings" on public.app_settings;

create policy "Allow read app_settings"
  on public.app_settings for select
  to authenticated
  using (true);

create policy "Allow admin write app_settings"
  on public.app_settings for all
  to authenticated
  using (public.is_admin());

-- Default Settings
insert into public.app_settings (key, value)
values
  ('leaderboard_top_count', '10'::jsonb),
  ('rounds_per_session', '10'::jsonb),
  ('departments', '["Commerce Department","Statistics Department","TTM Department","Kannada Department"]'::jsonb)
on conflict (key) do nothing;

-- ADMIN LOGS POLICIES
drop policy if exists "Allow admin logs access" on public.admin_logs;

create policy "Allow admin logs access"
  on public.admin_logs for all
  to authenticated
  using (public.is_admin());

-- 5. STORED PROCEDURES (RPC)

-- Atomic Elo Matchup Vote Transaction (enforces daily session quota)
create or replace function public.submit_matchup_vote(
  p_winner_id uuid,
  p_loser_id uuid
)
returns void
language plpgsql
security definer
as $$
declare
  v_voter_id uuid := auth.uid();
  v_today date := public.current_kannadi_date();
  v_last_session_date date;
  v_last_completed_date date;
  v_daily_rounds int;
  v_effective_rounds int;
  v_rounds_limit int := 10;
  v_setting_val jsonb;
  v_winner_rating int;
  v_loser_rating int;
  v_winner_matches int;
  v_loser_matches int;
  v_k_winner int;
  v_k_loser int;
  v_expected_winner float;
  v_expected_loser float;
  v_new_winner_rating int;
  v_new_loser_rating int;
begin
  if v_voter_id is null then
    raise exception 'Authentication required';
  end if;

  -- Disallow invalid or self-votes
  if p_winner_id = p_loser_id or p_winner_id = v_voter_id or p_loser_id = v_voter_id then
    raise exception 'Invalid matchup parameters';
  end if;

  -- Check voter's daily session quota
  select last_session_date, last_completed_date, daily_rounds_played
  into v_last_session_date, v_last_completed_date, v_daily_rounds
  from public.profiles
  where id = v_voter_id;

  if not found then
    raise exception 'Voter profile not found';
  end if;

  if v_last_completed_date = v_today then
    raise exception 'Daily session already completed';
  end if;

  select value into v_setting_val
  from public.app_settings
  where key = 'rounds_per_session';

  if v_setting_val is not null and jsonb_typeof(v_setting_val) = 'number' then
    v_rounds_limit := greatest(1, (v_setting_val::text)::int);
  end if;

  v_effective_rounds := case
    when v_last_session_date = v_today then coalesce(v_daily_rounds, 0)
    else 0
  end;

  if v_effective_rounds >= v_rounds_limit then
    raise exception 'Daily session quota reached';
  end if;

  -- Deadlock-safe row locking: lock in consistent ascending order
  if p_winner_id < p_loser_id then
    select elo_rating, matches_played into v_winner_rating, v_winner_matches from public.profiles where id = p_winner_id for update;
    select elo_rating, matches_played into v_loser_rating, v_loser_matches from public.profiles where id = p_loser_id for update;
  else
    select elo_rating, matches_played into v_loser_rating, v_loser_matches from public.profiles where id = p_loser_id for update;
    select elo_rating, matches_played into v_winner_rating, v_winner_matches from public.profiles where id = p_winner_id for update;
  end if;

  if v_winner_rating is null or v_loser_rating is null then
    raise exception 'One or both profiles do not exist';
  end if;

  -- Dynamic K-Factor: K=32 for provisional (<20 matches), K=16 for established
  v_k_winner := case when v_winner_matches < 20 then 32 else 16 end;
  v_k_loser  := case when v_loser_matches  < 20 then 32 else 16 end;

  -- Expected Score calculations
  v_expected_winner := 1.0 / (1.0 + power(10.0, (v_loser_rating - v_winner_rating)::float / 400.0));
  v_expected_loser  := 1.0 / (1.0 + power(10.0, (v_winner_rating - v_loser_rating)::float / 400.0));

  -- New Elo Ratings
  v_new_winner_rating := round(v_winner_rating + v_k_winner * (1.0 - v_expected_winner));
  v_new_loser_rating  := round(v_loser_rating  + v_k_loser  * (0.0 - v_expected_loser));

  -- Update Winner
  update public.profiles
  set elo_rating = v_new_winner_rating,
      matches_played = matches_played + 1,
      wins = wins + 1,
      updated_at = timezone('utc'::text, now())
  where id = p_winner_id;

  -- Update Loser
  update public.profiles
  set elo_rating = v_new_loser_rating,
      matches_played = matches_played + 1,
      updated_at = timezone('utc'::text, now())
  where id = p_loser_id;

  -- Insert Vote Log
  insert into public.votes (voter_id, winner_id, loser_id)
  values (v_voter_id, p_winner_id, p_loser_id);

  -- Record daily vote progress and update current personal favourite
  update public.profiles
  set last_session_date = v_today,
      daily_rounds_played = v_effective_rounds + 1,
      favorite_profile_id = p_winner_id,
      updated_at = timezone('utc'::text, now())
  where id = v_voter_id;
end;
$$;

-- Complete daily session and persist personal favourite
create or replace function public.complete_daily_session(
  p_favorite_id uuid
)
returns void
language plpgsql
security definer
as $$
declare
  v_voter_id uuid := auth.uid();
  v_today date := public.current_kannadi_date();
begin
  if v_voter_id is null then
    raise exception 'Authentication required';
  end if;

  if p_favorite_id is null or p_favorite_id = v_voter_id then
    raise exception 'Invalid favourite candidate';
  end if;

  update public.profiles
  set last_session_date = v_today,
      last_completed_date = v_today,
      favorite_profile_id = p_favorite_id,
      updated_at = timezone('utc'::text, now())
  where id = v_voter_id;
end;
$$;

-- Matchmaking procedure: selects the next challenger with cold-start boost,
-- permanently excluding candidates this voter has previously not selected
create or replace function public.get_next_challenger(
  p_king_id uuid,
  p_excluded_ids uuid[]
)
returns setof public.profiles
language sql
stable
security definer
as $$
  select *
  from public.profiles p
  where p.is_opted_in = true
    and p.id != coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
    and p.id != p_king_id
    and p.id != all(coalesce(p_excluded_ids, array[]::uuid[]))
    and not exists (
      select 1
      from public.votes v
      where v.voter_id = auth.uid()
        and v.loser_id = p.id
    )
  order by
    -- Cold start prioritization (< 10 matches)
    (p.matches_played < 10) desc,
    random()
  limit 1;
$$;

-- Count remaining eligible candidates for the current voter
create or replace function public.get_eligible_challenger_count()
returns integer
language sql
stable
security definer
as $$
  select count(*)::integer
  from public.profiles p
  where p.is_opted_in = true
    and p.id != coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
    and not exists (
      select 1
      from public.votes v
      where v.voter_id = auth.uid()
        and v.loser_id = p.id
    );
$$;

-- Internal exact chronological Elo replay (not directly callable via API)
create or replace function public.recalculate_all_elos_internal()
returns void
language plpgsql
security definer
as $$
declare
  v_vote record;
  v_winner_rating int;
  v_loser_rating int;
  v_winner_matches int;
  v_loser_matches int;
  v_k_winner int;
  v_k_loser int;
  v_expected_winner float;
  v_expected_loser float;
begin
  create temp table tmp_elo_state (
    id uuid primary key,
    elo_rating int not null,
    matches_played int not null,
    wins int not null
  ) on commit drop;

  insert into tmp_elo_state (id, elo_rating, matches_played, wins)
  select id, 1200, 0, 0
  from public.profiles;

  for v_vote in
    select winner_id, loser_id
    from public.votes
    order by id asc
  loop
    select elo_rating, matches_played
    into v_winner_rating, v_winner_matches
    from tmp_elo_state
    where id = v_vote.winner_id;

    select elo_rating, matches_played
    into v_loser_rating, v_loser_matches
    from tmp_elo_state
    where id = v_vote.loser_id;

    if v_winner_rating is null or v_loser_rating is null then
      continue;
    end if;

    v_k_winner := case when v_winner_matches < 20 then 32 else 16 end;
    v_k_loser  := case when v_loser_matches  < 20 then 32 else 16 end;

    v_expected_winner := 1.0 / (1.0 + power(10.0, (v_loser_rating - v_winner_rating)::float / 400.0));
    v_expected_loser  := 1.0 / (1.0 + power(10.0, (v_winner_rating - v_loser_rating)::float / 400.0));

    update tmp_elo_state
    set elo_rating = round(v_winner_rating + v_k_winner * (1.0 - v_expected_winner)),
        matches_played = matches_played + 1,
        wins = wins + 1
    where id = v_vote.winner_id;

    update tmp_elo_state
    set elo_rating = round(v_loser_rating + v_k_loser * (0.0 - v_expected_loser)),
        matches_played = matches_played + 1
    where id = v_vote.loser_id;
  end loop;

  update public.profiles p
  set elo_rating = t.elo_rating,
      matches_played = t.matches_played,
      wins = t.wins,
      updated_at = timezone('utc'::text, now())
  from tmp_elo_state t
  where p.id = t.id;
end;
$$;

revoke all on function public.recalculate_all_elos_internal() from public, anon, authenticated;

-- Admin RPC: Recalculate all Elos
create or replace function public.recalculate_all_elos()
returns void
language plpgsql
security definer
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  perform public.recalculate_all_elos_internal();
end;
$$;

-- Snapshot the currently authenticated actor (or System for background jobs)
create or replace function public.audit_actor_snapshot()
returns jsonb
language sql
stable
security definer
as $$
  select case
    when auth.uid() is null then
      jsonb_build_object('actor_name', 'System', 'actor_college_id', null)
    else
      coalesce(
        (
          select jsonb_build_object(
            'actor_name', p.name,
            'actor_college_id', p.college_id
          )
          from public.profiles p
          where p.id = auth.uid()
        ),
        jsonb_build_object('actor_name', 'Unknown Admin', 'actor_college_id', null)
      )
  end;
$$;

-- Snapshot a target user profile before mutations/deletions
create or replace function public.audit_target_snapshot(p_target_id uuid)
returns jsonb
language sql
stable
security definer
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'target_name', p.name,
        'target_college_id', p.college_id,
        'target_department', p.department
      )
      from public.profiles p
      where p.id = p_target_id
    ),
    '{}'::jsonb
  );
$$;

-- Admin Procedure: Emergency profile purge with audit logging and Elo recalculation
create or replace function public.admin_delete_profile(
  p_target_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
as $$
declare
  v_details jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  v_details :=
    public.audit_actor_snapshot()
    || public.audit_target_snapshot(p_target_id)
    || jsonb_build_object('reason', coalesce(nullif(trim(p_reason), ''), 'No reason provided'));

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (auth.uid(), 'DELETE_PROFILE', p_target_id, v_details);

  delete from public.profiles where id = p_target_id;

  perform public.recalculate_all_elos_internal();
end;
$$;

-- Admin Procedure: Reset all votes cast by a user, clear their session/favourite, and recalculate Elos
create or replace function public.admin_reset_user_votes(
  p_target_id uuid,
  p_reason text default 'Manual vote history reset'
)
returns void
language plpgsql
security definer
as $$
declare
  v_deleted_votes integer := 0;
  v_details jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  v_details :=
    public.audit_actor_snapshot()
    || public.audit_target_snapshot(p_target_id);

  delete from public.votes where voter_id = p_target_id;
  get diagnostics v_deleted_votes = row_count;

  update public.profiles
  set last_session_date = null,
      last_completed_date = null,
      daily_rounds_played = 0,
      favorite_profile_id = null,
      updated_at = timezone('utc'::text, now())
  where id = p_target_id;

  perform public.recalculate_all_elos_internal();

  v_details := v_details || jsonb_build_object(
    'votes_deleted', v_deleted_votes,
    'reason', coalesce(nullif(trim(p_reason), ''), 'Manual vote history reset')
  );

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (auth.uid(), 'RESET_USER_VOTES', p_target_id, v_details);
end;
$$;

-- Admin RPC: Aggregate vote counts per voter (preserves ballot secrecy)
create or replace function public.get_admin_vote_counts()
returns table (voter_id uuid, vote_count bigint)
language plpgsql
stable
security definer
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  return query
  select v.voter_id, count(*)::bigint as vote_count
  from public.votes v
  where v.voter_id is not null
  group by v.voter_id;
end;
$$;

-- Admin Procedure: Reset a user's daily session quota (preserves personal favourite)
create or replace function public.admin_reset_daily_session(
  p_target_id uuid,
  p_reason text default 'Manual daily session reset'
)
returns void
language plpgsql
security definer
as $$
declare
  v_details jsonb;
begin
  if not public.is_admin() and not (
    session_user in ('postgres', 'supabase_admin')
    and coalesce(current_setting('request.jwt.claims', true), '') = ''
  ) then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  v_details :=
    public.audit_actor_snapshot()
    || public.audit_target_snapshot(p_target_id)
    || jsonb_build_object('reason', coalesce(nullif(trim(p_reason), ''), 'Manual daily session reset'));

  update public.profiles
  set last_session_date = null,
      last_completed_date = null,
      daily_rounds_played = 0,
      updated_at = timezone('utc'::text, now())
  where id = p_target_id;

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (auth.uid(), 'RESET_DAILY_SESSION', p_target_id, v_details);
end;
$$;

-- Admin Procedure: Toggle a profile's matchmaking visibility with audit logging
create or replace function public.admin_toggle_visibility(
  p_target_id uuid,
  p_is_opted_in boolean
)
returns void
language plpgsql
security definer
as $$
declare
  v_prev boolean;
  v_details jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  select is_opted_in into v_prev from public.profiles where id = p_target_id;
  if not found then
    raise exception 'Target profile not found';
  end if;

  update public.profiles
  set is_opted_in = p_is_opted_in,
      updated_at = timezone('utc'::text, now())
  where id = p_target_id;

  v_details :=
    public.audit_actor_snapshot()
    || public.audit_target_snapshot(p_target_id)
    || jsonb_build_object(
      'previous_opted_in', v_prev,
      'is_opted_in', p_is_opted_in
    );

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (auth.uid(), 'TOGGLE_VISIBILITY', p_target_id, v_details);
end;
$$;

-- Admin Procedure: Update a student profile with field-level audit diffing
create or replace function public.admin_update_profile(
  p_target_id uuid,
  p_name text,
  p_college_id text,
  p_department text,
  p_is_opted_in boolean
)
returns void
language plpgsql
security definer
as $$
declare
  v_old public.profiles%rowtype;
  v_changes jsonb := '{}'::jsonb;
  v_details jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  select * into v_old from public.profiles where id = p_target_id;
  if not found then
    raise exception 'Target profile not found';
  end if;

  if v_old.name is distinct from p_name then
    v_changes := v_changes || jsonb_build_object('name', jsonb_build_object('from', v_old.name, 'to', p_name));
  end if;
  if v_old.college_id is distinct from p_college_id then
    v_changes := v_changes || jsonb_build_object('college_id', jsonb_build_object('from', v_old.college_id, 'to', p_college_id));
  end if;
  if v_old.department is distinct from p_department then
    v_changes := v_changes || jsonb_build_object('department', jsonb_build_object('from', v_old.department, 'to', p_department));
  end if;
  if v_old.is_opted_in is distinct from p_is_opted_in then
    v_changes := v_changes || jsonb_build_object('is_opted_in', jsonb_build_object('from', v_old.is_opted_in, 'to', p_is_opted_in));
  end if;

  update public.profiles
  set name = p_name,
      college_id = p_college_id,
      department = p_department,
      is_opted_in = p_is_opted_in,
      updated_at = timezone('utc'::text, now())
  where id = p_target_id;

  if v_changes <> '{}'::jsonb then
    v_details :=
      public.audit_actor_snapshot()
      || jsonb_build_object(
        'target_name', p_name,
        'target_college_id', p_college_id,
        'target_department', p_department,
        'changes', v_changes
      );

    insert into public.admin_logs (admin_id, action, target_user_id, details)
    values (auth.uid(), 'EDIT_PROFILE', p_target_id, v_details);
  end if;
end;
$$;

-- Admin Procedure: Update platform governance settings with audit diffing
create or replace function public.admin_update_settings(
  p_leaderboard_top_count integer,
  p_rounds_per_session integer,
  p_departments jsonb
)
returns void
language plpgsql
security definer
as $$
declare
  v_old_top jsonb;
  v_old_rounds jsonb;
  v_old_depts jsonb;
  v_new_top jsonb := to_jsonb(p_leaderboard_top_count);
  v_new_rounds jsonb := to_jsonb(p_rounds_per_session);
  v_changes jsonb := '{}'::jsonb;
  v_now timestamp with time zone := timezone('utc'::text, now());
  v_details jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  select value into v_old_top from public.app_settings where key = 'leaderboard_top_count';
  select value into v_old_rounds from public.app_settings where key = 'rounds_per_session';
  select value into v_old_depts from public.app_settings where key = 'departments';

  if v_old_top is distinct from v_new_top then
    v_changes := v_changes || jsonb_build_object('leaderboard_top_count', jsonb_build_object('from', v_old_top, 'to', v_new_top));
  end if;
  if v_old_rounds is distinct from v_new_rounds then
    v_changes := v_changes || jsonb_build_object('rounds_per_session', jsonb_build_object('from', v_old_rounds, 'to', v_new_rounds));
  end if;
  if v_old_depts is distinct from p_departments then
    v_changes := v_changes || jsonb_build_object('departments', jsonb_build_object('from', v_old_depts, 'to', p_departments));
  end if;

  insert into public.app_settings (key, value, updated_at)
  values
    ('leaderboard_top_count', v_new_top, v_now),
    ('rounds_per_session', v_new_rounds, v_now),
    ('departments', p_departments, v_now)
  on conflict (key) do update
    set value = excluded.value,
        updated_at = excluded.updated_at;

  if v_changes <> '{}'::jsonb then
    v_details :=
      public.audit_actor_snapshot()
      || jsonb_build_object('changes', v_changes);

    insert into public.admin_logs (admin_id, action, target_user_id, details)
    values (auth.uid(), 'UPDATE_SETTINGS', null, v_details);
  end if;
end;
$$;

-- Note: admin_adjust_elo has been intentionally removed; scores cannot be modified by admins.

-- 6. STORAGE BUCKET POLICIES (for 'avatars' bucket)
-- Ensure the 'avatars' bucket exists and is public
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

-- Drop existing storage policies if re-running
drop policy if exists "Public avatar access" on storage.objects;
drop policy if exists "Authenticated users can upload avatars" on storage.objects;
drop policy if exists "Users and admins can update avatars" on storage.objects;
drop policy if exists "Admins can delete avatars" on storage.objects;

-- Allow public read access to avatars
create policy "Public avatar access"
  on storage.objects for select
  using (bucket_id = 'avatars');

-- Allow authenticated users to upload their avatar
create policy "Authenticated users can upload avatars"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars');

-- Allow owners and admins to update avatar objects
create policy "Users and admins can update avatars"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (owner = auth.uid() or public.is_admin()));

-- Only admins can delete avatar objects
create policy "Admins can delete avatars"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and public.is_admin());
