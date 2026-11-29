-- ==============================================================================
-- ZIPBI: INITIAL SUPER ADMIN PROVISIONING
-- Run this script once in your Supabase SQL Editor.
-- It creates the authentic Super Admin user in auth.users with confirmed email,
-- and links it to public.admins with role = 'SUPER_ADMIN'.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_user_id UUID := gen_random_uuid();
  v_email TEXT := 'amarnath@zipbi.in';
  v_password TEXT := 'Zipbi@SuperAdmin2026!';
  v_name TEXT := 'Amarnath B';
BEGIN
  -- 1. Create or update user in Supabase auth.users
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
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
      confirmation_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      v_email,
      crypt(v_password, gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}',
      json_build_object('full_name', v_name, 'role', 'SUPER_ADMIN'),
      now(),
      now(),
      encode(gen_random_bytes(32), 'hex')
    );
  ELSE
    SELECT id INTO v_user_id FROM auth.users WHERE email = v_email;
    UPDATE auth.users 
    SET 
      encrypted_password = crypt(v_password, gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_user_meta_data = json_build_object('full_name', v_name, 'role', 'SUPER_ADMIN'),
      updated_at = now()
    WHERE id = v_user_id;
  END IF;

  -- 2. Upsert record in public.admins linking to the auth.users ID
  INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
  VALUES (v_user_id, v_email, v_name, 'SUPER_ADMIN', 'active', now(), now())
  ON CONFLICT (email) DO UPDATE
  SET 
    id = v_user_id,
    full_name = v_name,
    role = 'SUPER_ADMIN',
    status = 'active',
    updated_at = now();

  RAISE NOTICE 'Super Admin % (ID: %) successfully configured.', v_email, v_user_id;
END $$;
