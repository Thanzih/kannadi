-- ==============================================================================
-- KANNADI (കണ്ണാടി) — 20 DEMO PROFILES SEED SCRIPT
-- ==============================================================================
-- Instructions:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard/project/abnztzqwjzexqsfvszhb
-- 2. Go to "SQL Editor" > "New Query"
-- 3. Paste this script and click "Run"
-- ==============================================================================

do $$
declare
  demo_users record;
  new_uid uuid;
begin
  -- Temporary table of realistic demo college students
  create temp table if not exists tmp_demo_profiles (
    name text,
    college_id text,
    photo_url text,
    gender text,
    department text,
    email text
  ) on commit drop;

  -- 20 High-Quality Student Profiles
  insert into tmp_demo_profiles (name, college_id, photo_url, gender, department, email)
  values
  (
    'Aarav Sharma',
    '1001',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=800&q=80',
    'male',
    'Commerce Department',
    'aarav.demo@kannadi.app'
  ),
  (
    'Diya Menon',
    '1002',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=800&q=80',
    'female',
    'Statistics Department',
    'diya.demo@kannadi.app'
  ),
  (
    'Rohan Varma',
    '1003',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=800&q=80',
    'male',
    'TTM Department',
    'rohan.demo@kannadi.app'
  ),
  (
    'Ananya Patel',
    '1004',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=800&q=80',
    'female',
    'Kannada Department',
    'ananya.demo@kannadi.app'
  ),
  (
    'Siddharth Pillai',
    '1005',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=800&q=80',
    'male',
    'Commerce Department',
    'siddharth.demo@kannadi.app'
  ),
  (
    'Meera Nambiar',
    '1006',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80',
    'female',
    'Statistics Department',
    'meera.demo@kannadi.app'
  ),
  (
    'Kevin Mathew',
    '1007',
    'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=800&q=80',
    'male',
    'TTM Department',
    'kevin.demo@kannadi.app'
  ),
  (
    'Riya Sen',
    '1008',
    'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=800&q=80',
    'female',
    'Kannada Department',
    'riya.demo@kannadi.app'
  ),
  (
    'Farhan Ali',
    '1009',
    'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=800&q=80',
    'male',
    'Commerce Department',
    'farhan.demo@kannadi.app'
  ),
  (
    'Sneha Kulkarni',
    '1010',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80',
    'female',
    'Statistics Department',
    'sneha.demo@kannadi.app'
  ),
  (
    'Arjun Nair',
    '1011',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=800&q=80',
    'male',
    'TTM Department',
    'arjun.demo@kannadi.app'
  ),
  (
    'Nandini Krishnan',
    '1012',
    'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=800&q=80',
    'female',
    'Kannada Department',
    'nandini.demo@kannadi.app'
  ),
  (
    'Vivek Menon',
    '1013',
    'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=800&q=80',
    'male',
    'Commerce Department',
    'vivek.demo@kannadi.app'
  ),
  (
    'Kavya Iyer',
    '1014',
    'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=crop&w=800&q=80',
    'female',
    'Statistics Department',
    'kavya.demo@kannadi.app'
  ),
  (
    'Aditya Verma',
    '1015',
    'https://images.unsplash.com/photo-1480455624313-e29b44bbfde1?auto=format&fit=crop&w=800&q=80',
    'male',
    'TTM Department',
    'aditya.demo@kannadi.app'
  ),
  (
    'Pooja Warrier',
    '1016',
    'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=800&q=80',
    'female',
    'Kannada Department',
    'pooja.demo@kannadi.app'
  ),
  (
    'Nikhil Jose',
    '1017',
    'https://images.unsplash.com/photo-1504257432389-52343af06ae3?auto=format&fit=crop&w=800&q=80',
    'male',
    'Commerce Department',
    'nikhil.demo@kannadi.app'
  ),
  (
    'Shruti Hegde',
    '1018',
    'https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43?auto=format&fit=crop&w=800&q=80',
    'female',
    'Statistics Department',
    'shruti.demo@kannadi.app'
  ),
  (
    'Karthik Raj',
    '1019',
    'https://images.unsplash.com/photo-1463453091185-61582044d556?auto=format&fit=crop&w=800&q=80',
    'male',
    'TTM Department',
    'karthik.demo@kannadi.app'
  ),
  (
    'Lakshmi Thomas',
    '1020',
    'https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?auto=format&fit=crop&w=800&q=80',
    'female',
    'Kannada Department',
    'lakshmi.demo@kannadi.app'
  );

  -- Loop and safely insert into auth.users + public.profiles
  for demo_users in select * from tmp_demo_profiles loop
    if not exists (select 1 from public.profiles where college_id = demo_users.college_id) then
      new_uid := gen_random_uuid();

      -- 1. Create matching auth.users entry
      insert into auth.users (
        id,
        instance_id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at
      ) values (
        new_uid,
        '00000000-0000-0000-0000-000000000000',
        'authenticated',
        'authenticated',
        demo_users.email,
        '',
        now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', demo_users.name),
        now(),
        now()
      );

      -- 2. Create public profile entry (uses default 1200 Elo, 0 matches, 0 wins)
      insert into public.profiles (
        id,
        name,
        college_id,
        photo_url,
        gender,
        department,
        is_opted_in,
        is_admin,
        created_at,
        updated_at
      ) values (
        new_uid,
        demo_users.name,
        demo_users.college_id,
        demo_users.photo_url,
        demo_users.gender,
        demo_users.department,
        true,
        false,
        now(),
        now()
      );
    end if;
  end loop;
end $$;
