-- ==============================================================================
-- ZIPBI DATABASE: PROVISION BOTH SUPER ADMIN ACCOUNTS
-- ==============================================================================
-- Run this script in the Supabase Dashboard SQL Editor (SQL Editor -> New Query).
-- It provisions:
--   1. auth.users (with proper tokens, confirmed status, and password hash)
--   2. auth.identities (required by GoTrue for email/password authentication)
--   3. public.admins (with SUPER_ADMIN role and 'active' status)
--
-- This script is completely idempotent (safe to run multiple times).
-- It resolves:
--   - "null value in column id of relation admins"
--   - "Database error querying schema"
--   - "Invalid login credentials"
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  -- Configuration for Admin 1: Averen Tech
  v_user1_id UUID;
  v_user1_email TEXT := 'averen.tech@gmail.com';
  v_user1_pass TEXT := 'ZipBi@SA-Admin';
  v_user1_name TEXT := 'Averen Tech';

  -- Configuration for Admin 2: ZipBi Official
  v_user2_id UUID;
  v_user2_email TEXT := 'zipbi.official@gmail.com';
  v_user2_pass TEXT := 'ZipBi@SA-Admin';
  v_user2_name TEXT := 'ZipBi Official';
BEGIN

  -- ============================================================================
  -- 1. PROVISION averen.tech@gmail.com
  -- ============================================================================
  SELECT id INTO v_user1_id FROM auth.users WHERE email = v_user1_email;

  IF v_user1_id IS NULL THEN
    v_user1_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new,
      email_change_token_current, phone_change, phone_change_token,
      reauthentication_token, is_super_admin, is_sso_user, is_anonymous
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_user1_id, 'authenticated', 'authenticated',
      v_user1_email, crypt(v_user1_pass, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
      jsonb_build_object('full_name', v_user1_name, 'role', 'SUPER_ADMIN'),
      now(), now(), '', '', '', '', '', '', '', '', false, false, false
    );
  ELSE
    UPDATE auth.users
    SET 
      encrypted_password = crypt(v_user1_pass, gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
      raw_user_meta_data = jsonb_build_object('full_name', v_user1_name, 'role', 'SUPER_ADMIN'),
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
    WHERE id = v_user1_id;
  END IF;

  DELETE FROM auth.identities WHERE user_id = v_user1_id AND provider = 'email';
  INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  VALUES (v_user1_id, v_user1_id, jsonb_build_object('sub', v_user1_id::text, 'email', v_user1_email), 'email', v_user1_id::text, now(), now(), now());

  INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
  VALUES (v_user1_id, v_user1_email, v_user1_name, 'SUPER_ADMIN', 'active', now(), now())
  ON CONFLICT (email) DO UPDATE
  SET id = v_user1_id, full_name = v_user1_name, role = 'SUPER_ADMIN', status = 'active', updated_at = now();

  RAISE NOTICE 'Admin 1: averen.tech@gmail.com successfully provisioned with ID %', v_user1_id;


  -- ============================================================================
  -- 2. PROVISION zipbi.official@gmail.com
  -- ============================================================================
  SELECT id INTO v_user2_id FROM auth.users WHERE email = v_user2_email;

  IF v_user2_id IS NULL THEN
    v_user2_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new,
      email_change_token_current, phone_change, phone_change_token,
      reauthentication_token, is_super_admin, is_sso_user, is_anonymous
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_user2_id, 'authenticated', 'authenticated',
      v_user2_email, crypt(v_user2_pass, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
      jsonb_build_object('full_name', v_user2_name, 'role', 'SUPER_ADMIN'),
      now(), now(), '', '', '', '', '', '', '', '', false, false, false
    );
  ELSE
    UPDATE auth.users
    SET 
      encrypted_password = crypt(v_user2_pass, gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
      raw_user_meta_data = jsonb_build_object('full_name', v_user2_name, 'role', 'SUPER_ADMIN'),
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
    WHERE id = v_user2_id;
  END IF;

  DELETE FROM auth.identities WHERE user_id = v_user2_id AND provider = 'email';
  INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  VALUES (v_user2_id, v_user2_id, jsonb_build_object('sub', v_user2_id::text, 'email', v_user2_email), 'email', v_user2_id::text, now(), now(), now());

  INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
  VALUES (v_user2_id, v_user2_email, v_user2_name, 'SUPER_ADMIN', 'active', now(), now())
  ON CONFLICT (email) DO UPDATE
  SET id = v_user2_id, full_name = v_user2_name, role = 'SUPER_ADMIN', status = 'active', updated_at = now();

  RAISE NOTICE 'Admin 2: zipbi.official@gmail.com successfully provisioned with ID %', v_user2_id;

END $$;
