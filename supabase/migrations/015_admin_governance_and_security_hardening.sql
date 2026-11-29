-- ==============================================================================
-- ZIPBI DATABASE MIGRATION 015: ADMIN GOVERNANCE & SECURITY HARDENING
-- ==============================================================================
-- Description:
-- 1. Updates get_admin_dashboard_stats() to strictly count role = 'ADMIN' for active_admins.
-- 2. Hardens public.admins against unauthorized role escalation via a BEFORE UPDATE trigger.
-- 3. Hardens get_top_contributors() and get_normal_admin_stats() to exclude Super Admins.
-- 4. Idempotent provisioning block for Super Admin accounts (zipbi.official & averen.tech).
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. FIX ACTIVE ADMIN COUNT IN DASHBOARD STATS RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'total_businesses', (SELECT count(*) FROM public.businesses),
    'published_businesses', (SELECT count(*) FROM public.businesses WHERE status = 'published' AND is_archived = false),
    'pending_reviews', (SELECT count(*) FROM public.businesses WHERE status = 'submitted' AND is_archived = false),
    'draft_businesses', (SELECT count(*) FROM public.businesses WHERE status = 'draft' AND is_archived = false),
    'archived_businesses', (SELECT count(*) FROM public.businesses WHERE is_archived = true OR status = 'archived'),
    'active_admins', (SELECT count(*) FROM public.admins WHERE status = 'active' AND role = 'ADMIN'),
    'active_normal_admins', (SELECT count(*) FROM public.admins WHERE status = 'active' AND role = 'ADMIN'),
    'active_super_admins', (SELECT count(*) FROM public.admins WHERE status = 'active' AND role = 'SUPER_ADMIN')
  ) INTO result;
  RETURN result;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. HARDEN LEADERBOARD & STATS RPCS (STRICTLY EXCLUDE SUPER ADMINS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_top_contributors(period TEXT DEFAULT 'month')
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_threshold TIMESTAMPTZ;
  v_result jsonb;
BEGIN
  IF period = 'week' THEN
    v_threshold := date_trunc('week', now());
  ELSIF period = 'month' THEN
    v_threshold := date_trunc('month', now());
  ELSE
    v_threshold := NULL;
  END IF;

  WITH qualifying_counts AS (
    SELECT 
      b.created_by AS admin_id,
      count(*)::int AS approved_count
    FROM public.businesses b
    WHERE b.status = 'published'
      AND b.is_archived = false
      AND (v_threshold IS NULL OR COALESCE(b.approved_at, b.created_at) >= v_threshold)
    GROUP BY b.created_by
    HAVING count(*) > 0
  ),
  ranked AS (
    SELECT 
      q.admin_id,
      COALESCE(a.full_name, 'Admin') AS admin_name,
      COALESCE(a.email, '') AS email,
      a.avatar_url,
      q.approved_count,
      RANK() OVER (ORDER BY q.approved_count DESC) AS rank
    FROM qualifying_counts q
    JOIN public.admins a ON a.id = q.admin_id
    WHERE a.role = 'ADMIN' AND a.status = 'active'
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'rank', r.rank,
      'admin_id', r.admin_id,
      'admin_name', r.admin_name,
      'email', r.email,
      'avatar_url', r.avatar_url,
      'approved_count', r.approved_count
    ) ORDER BY r.rank, r.approved_count DESC
  ), '[]'::jsonb) INTO v_result
  FROM ranked r;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_normal_admin_stats(target_admin_id UUID)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_published INT;
  v_submitted INT;
  v_draft INT;
  v_monthly_count INT;
  v_rank INT := NULL;
  v_result json;
BEGIN
  -- Submissions counts for this admin
  SELECT count(*) INTO v_published
  FROM public.businesses
  WHERE created_by = target_admin_id AND status = 'published' AND is_archived = false;

  SELECT count(*) INTO v_submitted
  FROM public.businesses
  WHERE created_by = target_admin_id AND status = 'submitted' AND is_archived = false;

  SELECT count(*) INTO v_draft
  FROM public.businesses
  WHERE created_by = target_admin_id AND status = 'draft' AND is_archived = false;

  -- Monthly approved count
  SELECT count(*) INTO v_monthly_count
  FROM public.businesses
  WHERE created_by = target_admin_id 
    AND status = 'published' 
    AND is_archived = false
    AND COALESCE(approved_at, created_at) >= date_trunc('month', now());

  -- Calculate monthly rank strictly among qualifying NORMAL admins (role = 'ADMIN', status = 'active')
  IF v_monthly_count > 0 THEN
    WITH monthly_contributions AS (
      SELECT 
        b.created_by,
        count(*) as approved_count,
        RANK() OVER (ORDER BY count(*) DESC) as pos
      FROM public.businesses b
      JOIN public.admins a ON a.id = b.created_by
      WHERE b.status = 'published' AND b.is_archived = false
        AND a.role = 'ADMIN' AND a.status = 'active'
        AND COALESCE(b.approved_at, b.created_at) >= date_trunc('month', now())
      GROUP BY b.created_by
      HAVING count(*) > 0
    )
    SELECT pos INTO v_rank
    FROM monthly_contributions
    WHERE created_by = target_admin_id;
  ELSE
    -- Do not assign ranks to admins with zero contributions!
    v_rank := NULL;
  END IF;

  SELECT json_build_object(
    'published', v_published,
    'under_review', v_submitted,
    'drafts', v_draft,
    'monthly_position', v_rank,
    'total_published_all_time', v_published
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. PREVENT PRIVILEGE ESCALATION ON public.admins
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_admin_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- If role is modified, only allow if caller is verified SUPER_ADMIN
  IF (NEW.role IS DISTINCT FROM OLD.role) THEN
    IF NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Security Violation: Only active Super Administrators can modify admin roles.';
    END IF;
  END IF;

  -- If status is modified to active/inactive/suspended by a non-super-admin,
  -- only allow pending -> active transition during verified invitation acceptance
  IF (NEW.status IS DISTINCT FROM OLD.status) THEN
    IF NOT public.is_super_admin() AND NOT (OLD.status = 'pending' AND NEW.status = 'active') THEN
      RAISE EXCEPTION 'Security Violation: Only active Super Administrators can modify account status.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_admin_role_escalation ON public.admins;
CREATE TRIGGER trg_prevent_admin_role_escalation
BEFORE UPDATE ON public.admins
FOR EACH ROW
EXECUTE FUNCTION public.prevent_admin_role_escalation();

-- ------------------------------------------------------------------------------
-- 4. REPAIR auth.users NULL TOKENS (PREVENTS "Database error querying schema")
-- ------------------------------------------------------------------------------
-- Supabase GoTrue throws HTTP 500 "Database error querying schema" if token
-- columns contain NULL instead of empty strings (''). This heals all existing records:
UPDATE auth.users
SET 
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change = COALESCE(email_change, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, ''),
  is_super_admin = COALESCE(is_super_admin, false),
  is_sso_user = COALESCE(is_sso_user, false),
  is_anonymous = COALESCE(is_anonymous, false)
WHERE 
  confirmation_token IS NULL
  OR recovery_token IS NULL
  OR email_change IS NULL
  OR email_change_token_new IS NULL
  OR email_change_token_current IS NULL
  OR phone_change IS NULL
  OR phone_change_token IS NULL
  OR reauthentication_token IS NULL
  OR is_super_admin IS NULL
  OR is_sso_user IS NULL
  OR is_anonymous IS NULL;

-- ------------------------------------------------------------------------------
-- 5. SUPER ADMIN PROVISIONING TEMPLATE FOR SUPABASE SQL EDITOR
-- ------------------------------------------------------------------------------
-- NOTE FOR OPERATORS:
-- Replace the placeholder values below with the actual passwords supplied
-- by the platform owner before running this block in Supabase SQL Editor.
-- DO NOT commit filled-in passwords back to version control.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_user_id UUID;
  -- Account 1: zipbi.official@gmail.com
  v_email_1 TEXT := 'zipbi.official@gmail.com';
  v_name_1 TEXT := 'ZipBi Official';
  v_pwd_1 TEXT := 'YOUR_ZIPBI_OFFICIAL_PASSWORD_HERE'; -- Replace before running

  -- Account 2: averen.tech@gmail.com
  v_email_2 TEXT := 'averen.tech@gmail.com';
  v_name_2 TEXT := 'Averen Tech';
  v_pwd_2 TEXT := 'YOUR_AVEREN_TECH_PASSWORD_HERE'; -- Replace before running
BEGIN
  -- Only execute user credential updates if placeholder has been replaced
  IF v_pwd_1 <> 'YOUR_ZIPBI_OFFICIAL_PASSWORD_HERE' THEN
    -- Account 1: auth.users
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_email_1) THEN
      v_user_id := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, recovery_token, email_change,
        email_change_token_new, email_change_token_current,
        phone_change, phone_change_token, reauthentication_token,
        is_super_admin, is_sso_user, is_anonymous
      ) VALUES (
        '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated',
        v_email_1, crypt(v_pwd_1, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
        json_build_object('full_name', v_name_1, 'role', 'SUPER_ADMIN'),
        now(), now(),
        '', '', '', '', '', '', '', '',
        false, false, false
      );
    ELSE
      SELECT id INTO v_user_id FROM auth.users WHERE email = v_email_1;
      UPDATE auth.users 
      SET 
        encrypted_password = crypt(v_pwd_1, gen_salt('bf')),
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
        raw_user_meta_data = json_build_object('full_name', v_name_1, 'role', 'SUPER_ADMIN'),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change = COALESCE(email_change, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change_token_current = COALESCE(email_change_token_current, ''),
        phone_change = COALESCE(phone_change, ''),
        phone_change_token = COALESCE(phone_change_token, ''),
        reauthentication_token = COALESCE(reauthentication_token, ''),
        is_super_admin = COALESCE(is_super_admin, false),
        is_sso_user = COALESCE(is_sso_user, false),
        is_anonymous = COALESCE(is_anonymous, false),
        updated_at = now()
      WHERE id = v_user_id;
    END IF;

    -- Account 1: public.admins
    INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
    VALUES (v_user_id, v_email_1, v_name_1, 'SUPER_ADMIN', 'active', now(), now())
    ON CONFLICT (email) DO UPDATE
    SET id = v_user_id, full_name = v_name_1, role = 'SUPER_ADMIN', status = 'active', updated_at = now();

    -- Account 1: auth.identities (Required by GoTrue for email/password authentication)
    DELETE FROM auth.identities WHERE user_id = v_user_id AND provider = 'email';
    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      v_user_id, v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', v_email_1),
      'email', v_user_id::text,
      now(), now(), now()
    );

    RAISE NOTICE 'Super Admin 1 (%) successfully provisioned with ID %', v_email_1, v_user_id;
  END IF;

  IF v_pwd_2 <> 'YOUR_AVEREN_TECH_PASSWORD_HERE' THEN
    -- Account 2: auth.users
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_email_2) THEN
      v_user_id := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, recovery_token, email_change,
        email_change_token_new, email_change_token_current,
        phone_change, phone_change_token, reauthentication_token,
        is_super_admin, is_sso_user, is_anonymous
      ) VALUES (
        '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated',
        v_email_2, crypt(v_pwd_2, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
        json_build_object('full_name', v_name_2, 'role', 'SUPER_ADMIN'),
        now(), now(),
        '', '', '', '', '', '', '', '',
        false, false, false
      );
    ELSE
      SELECT id INTO v_user_id FROM auth.users WHERE email = v_email_2;
      UPDATE auth.users 
      SET 
        encrypted_password = crypt(v_pwd_2, gen_salt('bf')),
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
        raw_user_meta_data = json_build_object('full_name', v_name_2, 'role', 'SUPER_ADMIN'),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change = COALESCE(email_change, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change_token_current = COALESCE(email_change_token_current, ''),
        phone_change = COALESCE(phone_change, ''),
        phone_change_token = COALESCE(phone_change_token, ''),
        reauthentication_token = COALESCE(reauthentication_token, ''),
        is_super_admin = COALESCE(is_super_admin, false),
        is_sso_user = COALESCE(is_sso_user, false),
        is_anonymous = COALESCE(is_anonymous, false),
        updated_at = now()
      WHERE id = v_user_id;
    END IF;

    -- Account 2: public.admins
    INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
    VALUES (v_user_id, v_email_2, v_name_2, 'SUPER_ADMIN', 'active', now(), now())
    ON CONFLICT (email) DO UPDATE
    SET id = v_user_id, full_name = v_name_2, role = 'SUPER_ADMIN', status = 'active', updated_at = now();

    -- Account 2: auth.identities (Required by GoTrue for email/password authentication)
    DELETE FROM auth.identities WHERE user_id = v_user_id AND provider = 'email';
    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      v_user_id, v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', v_email_2),
      'email', v_user_id::text,
      now(), now(), now()
    );

    RAISE NOTICE 'Super Admin 2 (%) successfully provisioned with ID %', v_email_2, v_user_id;
  END IF;
END $$;
