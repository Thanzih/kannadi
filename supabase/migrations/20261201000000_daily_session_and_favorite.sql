-- ==============================================================================
-- APP SETTINGS, DAILY SESSION QUOTA, PERSONAL FAVOURITE, AND ADMIN RESET
-- ==============================================================================

-- 0. Ensure app_settings table exists with RLS policies and defaults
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

insert into public.app_settings (key, value)
values
  ('leaderboard_top_count', '10'::jsonb),
  ('rounds_per_session', '10'::jsonb),
  ('departments', '["Commerce Department","Statistics Department","TTM Department","Kannada Department"]'::jsonb)
on conflict (key) do nothing;

-- 1. Add daily session tracking & personal favourite columns to profiles
alter table public.profiles
  add column if not exists last_session_date date,
  add column if not exists daily_rounds_played integer not null default 0,
  add column if not exists last_completed_date date,
  add column if not exists favorite_profile_id uuid references public.profiles(id) on delete set null;

alter table public.profiles
  drop constraint if exists profiles_college_id_four_digits,
  add constraint profiles_college_id_four_digits
    check (college_id ~ '^[0-9]{4}$');

create index if not exists idx_profiles_last_completed_date on public.profiles (last_completed_date);

-- 2. Consistent calendar date helper (IST / Asia/Kolkata)
create or replace function public.current_kannadi_date()
returns date
language sql
stable
as $$
  select timezone('Asia/Kolkata', now())::date;
$$;

-- 3. Update submit_matchup_vote to enforce daily session quota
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

  v_k_winner := case when v_winner_matches < 20 then 32 else 16 end;
  v_k_loser  := case when v_loser_matches  < 20 then 32 else 16 end;

  v_expected_winner := 1.0 / (1.0 + power(10.0, (v_loser_rating - v_winner_rating)::float / 400.0));
  v_expected_loser  := 1.0 / (1.0 + power(10.0, (v_winner_rating - v_loser_rating)::float / 400.0));

  v_new_winner_rating := round(v_winner_rating + v_k_winner * (1.0 - v_expected_winner));
  v_new_loser_rating  := round(v_loser_rating  + v_k_loser  * (0.0 - v_expected_loser));

  update public.profiles
  set elo_rating = v_new_winner_rating,
      matches_played = matches_played + 1,
      wins = wins + 1,
      updated_at = timezone('utc'::text, now())
  where id = p_winner_id;

  update public.profiles
  set elo_rating = v_new_loser_rating,
      matches_played = matches_played + 1,
      updated_at = timezone('utc'::text, now())
  where id = p_loser_id;

  insert into public.votes (voter_id, winner_id, loser_id)
  values (v_voter_id, p_winner_id, p_loser_id);

  update public.profiles
  set last_session_date = v_today,
      daily_rounds_played = v_effective_rounds + 1,
      favorite_profile_id = p_winner_id,
      updated_at = timezone('utc'::text, now())
  where id = v_voter_id;
end;
$$;

-- 4. Complete daily session and persist personal favourite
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

-- 5. Admin RPC: Reset a user's daily session (preserves personal favourite)
create or replace function public.admin_reset_daily_session(
  p_target_id uuid,
  p_reason text default 'Manual daily session reset'
)
returns void
language plpgsql
security definer
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  update public.profiles
  set last_session_date = null,
      last_completed_date = null,
      daily_rounds_played = 0,
      updated_at = timezone('utc'::text, now())
  where id = p_target_id;

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (
    auth.uid(),
    'RESET_DAILY_SESSION',
    p_target_id,
    jsonb_build_object('reason', coalesce(nullif(trim(p_reason), ''), 'Manual daily session reset'))
  );
end;
$$;

-- 6. Permanently exclude previously unselected (loser) candidates per voter
create index if not exists idx_votes_voter_loser
  on public.votes (voter_id, loser_id);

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
    (p.matches_played < 10) desc,
    random()
  limit 1;
$$;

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

-- 7. Cascade-delete votes cast by a deleted user & recalculate remaining Elos
alter table public.votes
  drop constraint if exists votes_voter_id_fkey,
  add constraint votes_voter_id_fkey
    foreign key (voter_id) references public.profiles(id) on delete cascade;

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

create or replace function public.admin_delete_profile(
  p_target_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (auth.uid(), 'DELETE_PROFILE', p_target_id, jsonb_build_object('reason', p_reason));

  delete from public.profiles where id = p_target_id;

  perform public.recalculate_all_elos_internal();
end;
$$;

-- 8. Admin RPC: Reset all votes cast by a user, clear their session/favourite, and recalculate Elos
create or replace function public.admin_reset_user_votes(
  p_target_id uuid,
  p_reason text default 'Manual vote history reset'
)
returns void
language plpgsql
security definer
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  delete from public.votes where voter_id = p_target_id;

  update public.profiles
  set last_session_date = null,
      last_completed_date = null,
      daily_rounds_played = 0,
      favorite_profile_id = null,
      updated_at = timezone('utc'::text, now())
  where id = p_target_id;

  perform public.recalculate_all_elos_internal();

  insert into public.admin_logs (admin_id, action, target_user_id, details)
  values (
    auth.uid(),
    'RESET_USER_VOTES',
    p_target_id,
    jsonb_build_object('reason', coalesce(nullif(trim(p_reason), ''), 'Manual vote history reset'))
  );
end;
$$;

-- 9. Admin RPC: Aggregate vote counts per voter (preserves ballot secrecy)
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
