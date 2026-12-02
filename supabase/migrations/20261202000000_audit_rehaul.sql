-- Audit Rehaul: Rich actor/target snapshots and complete admin action coverage

create index if not exists idx_admin_logs_action_created
  on public.admin_logs (action, created_at desc);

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

-- One-time backfill for existing audit logs (actor and target snapshots)
update public.admin_logs l
set details = coalesce(l.details, '{}'::jsonb) || jsonb_build_object(
  'actor_name', p.name,
  'actor_college_id', p.college_id
)
from public.profiles p
where l.admin_id = p.id
  and (l.details->>'actor_name') is null;

update public.admin_logs l
set details = coalesce(l.details, '{}'::jsonb) || jsonb_build_object(
  'target_name', p.name,
  'target_college_id', p.college_id,
  'target_department', p.department
)
from public.profiles p
where l.target_user_id = p.id
  and (l.details->>'target_name') is null;

-- Backfill already-deleted users from auth.users metadata when available
update public.admin_logs l
set details = coalesce(l.details, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
  'target_name', coalesce(
    nullif(u.raw_user_meta_data->>'name', ''),
    nullif(u.raw_user_meta_data->>'full_name', '')
  ),
  'target_college_id', coalesce(
    nullif(u.raw_user_meta_data->>'college_id', ''),
    nullif(split_part(u.email, '@', 1), '')
  )
))
from auth.users u
where l.target_user_id = u.id
  and (l.details->>'target_name') is null
  and (
    nullif(u.raw_user_meta_data->>'name', '') is not null
    or nullif(u.raw_user_meta_data->>'full_name', '') is not null
    or nullif(u.raw_user_meta_data->>'college_id', '') is not null
    or nullif(split_part(u.email, '@', 1), '') is not null
  );
