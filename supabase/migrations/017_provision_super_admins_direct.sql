-- ==============================================================================
-- ZIPBI DATABASE FIX: PROVISION SUPER ADMIN & AUTH IDENTITIES
-- ==============================================================================
-- Purpose:
-- Fixes "Invalid login credentials" by inserting both auth.users AND the
-- corresponding auth.identities entry required by Supabase GoTrue Auth.
-- Run this in the Supabase Dashboard SQL Editor.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_user_id UUID;
  v_email TEXT := 'averen.tech@gmail.com';
  v_password TEXT := 'ZipBi@SA-Admin';
BEGIN
  -- 1. Check if user exists in auth.users
  SELECT id INTO v_user_id FROM auth.users WHERE email = v_email;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change,
      email_change_token_new,
      email_change_token_current,
      phone_change,
      phone_change_token,
      reauthentication_token,
      is_super_admin,
      is_sso_user,
      is_anonymous
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      v_email,
      crypt(v_password, gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
      '{"full_name":"Averen Tech","role":"SUPER_ADMIN"}',
      now(),
      now(),
      '', '', '', '', '', '', '', '',
      false, false, false
    );
  ELSE
    UPDATE auth.users
    SET 
      encrypted_password = crypt(v_password, gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"SUPER_ADMIN"}',
      raw_user_meta_data = '{"full_name":"Averen Tech","role":"SUPER_ADMIN"}',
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

  -- 2. Ensure auth.identities has matching email provider record
  DELETE FROM auth.identities WHERE user_id = v_user_id AND provider = 'email';
  
  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    v_user_id,
    v_user_id,
    jsonb_build_object('sub', v_user_id::text, 'email', v_email),
    'email',
    v_user_id::text,
    now(),
    now(),
    now()
  );

  -- 3. Ensure public.admins record exists and links correctly
  INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
  VALUES (v_user_id, v_email, 'Averen Tech', 'SUPER_ADMIN', 'active', now(), now())
  ON CONFLICT (email) DO UPDATE
  SET 
    id = v_user_id,
    full_name = 'Averen Tech',
    role = 'SUPER_ADMIN',
    status = 'active',
    updated_at = now();

  RAISE NOTICE 'Super Admin averen.tech@gmail.com successfully configured with ID %', v_user_id;
END $$;
