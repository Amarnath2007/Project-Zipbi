-- ==============================================================================
-- ZIPBI DATABASE: GRANT ADMIN ACCESS TO sadhanashreearun07@gmail.com
-- ==============================================================================
-- Run this in your Supabase Dashboard SQL Editor (SQL Editor -> New Query).
-- It links the existing auth.users record to public.admins and activates it.
-- ==============================================================================

DO $$
DECLARE
  v_user_id UUID;
  v_email TEXT := 'sadhanashreearun07@gmail.com';
  v_full_name TEXT := 'Sadhana Shree A';
  v_role TEXT := 'ADMIN'; -- Change to 'SUPER_ADMIN' if Super Admin access is desired
BEGIN
  -- 1. Locate user in auth.users
  SELECT id INTO v_user_id FROM auth.users WHERE email = v_email;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User % does not exist in auth.users. Please create or invite the user first.', v_email;
  END IF;

  -- 2. Ensure email is confirmed so login succeeds without email verification blocks
  UPDATE auth.users
  SET 
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', v_role, 'provider', 'email'),
    raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_full_name, 'role', v_role),
    updated_at = now()
  WHERE id = v_user_id;

  -- 3. Upsert admin profile in public.admins
  INSERT INTO public.admins (
    id,
    email,
    full_name,
    role,
    status,
    created_at,
    updated_at
  ) VALUES (
    v_user_id,
    v_email,
    v_full_name,
    v_role::public.admin_role,
    'active',
    now(),
    now()
  )
  ON CONFLICT (email) DO UPDATE
  SET 
    id = v_user_id,
    full_name = EXCLUDED.full_name,
    role = v_role::public.admin_role,
    status = 'active',
    updated_at = now();

  RAISE NOTICE 'Admin access granted successfully to % (ID: %) with role %', v_email, v_user_id, v_role;
END $$;
