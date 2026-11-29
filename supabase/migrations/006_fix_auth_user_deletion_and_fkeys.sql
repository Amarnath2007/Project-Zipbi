-- ==============================================================================
-- ZIPBI: FIX AUTH USER DELETION & FOREIGN KEY CONSTRAINTS
-- Migration: 006_fix_auth_user_deletion_and_fkeys.sql
--
-- Fixes:
-- 1. Normalizes NULL auth.users columns to prevent GoTrue Go driver scan errors
--    ("Database error loading user" / "converting NULL to string is unsupported").
-- 2. Modifies public.admins.invited_by foreign key to ON DELETE SET NULL so
--    deleting an admin never violates foreign key constraints.
-- 3. Ensures businesses and activity logs safely retain their data (ON DELETE SET NULL).
-- ==============================================================================

-- 1. FIX FOREIGN KEY: public.admins.invited_by
-- Change from NO ACTION/RESTRICT to ON DELETE SET NULL
DO $$
BEGIN
  -- Drop existing constraint if it exists
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'admins_invited_by_fkey' 
    AND table_name = 'admins'
  ) THEN
    ALTER TABLE public.admins DROP CONSTRAINT admins_invited_by_fkey;
  END IF;

  -- Re-add with ON DELETE SET NULL
  ALTER TABLE public.admins
  ADD CONSTRAINT admins_invited_by_fkey
  FOREIGN KEY (invited_by) REFERENCES public.admins(id) ON DELETE SET NULL;
END $$;


-- 2. FIX FOREIGN KEYS ON BUSINESSES & ACTIVITY LOGS (Ensure SET NULL)
DO $$
BEGIN
  -- businesses.created_by
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'businesses_created_by_fkey' 
    AND table_name = 'businesses'
  ) THEN
    ALTER TABLE public.businesses DROP CONSTRAINT businesses_created_by_fkey;
    ALTER TABLE public.businesses
    ADD CONSTRAINT businesses_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.admins(id) ON DELETE SET NULL;
  END IF;

  -- businesses.approved_by
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'businesses_approved_by_fkey' 
    AND table_name = 'businesses'
  ) THEN
    ALTER TABLE public.businesses DROP CONSTRAINT businesses_approved_by_fkey;
    ALTER TABLE public.businesses
    ADD CONSTRAINT businesses_approved_by_fkey
    FOREIGN KEY (approved_by) REFERENCES public.admins(id) ON DELETE SET NULL;
  END IF;

  -- activity_logs.performed_by
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'activity_logs_performed_by_fkey' 
    AND table_name = 'activity_logs'
  ) THEN
    ALTER TABLE public.activity_logs DROP CONSTRAINT activity_logs_performed_by_fkey;
    ALTER TABLE public.activity_logs
    ADD CONSTRAINT activity_logs_performed_by_fkey
    FOREIGN KEY (performed_by) REFERENCES public.admins(id) ON DELETE SET NULL;
  END IF;
END $$;


-- 3. NORMALIZE auth.users SCHEMA DATA FOR GOTRUE COMPATIBILITY
-- Fixes "Database error loading user" caused by NULL values in Go driver string fields
UPDATE auth.users
SET 
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  is_sso_user = COALESCE(is_sso_user, false),
  is_anonymous = COALESCE(is_anonymous, false)
WHERE 
  confirmation_token IS NULL 
  OR recovery_token IS NULL 
  OR email_change_token_new IS NULL 
  OR email_change IS NULL 
  OR phone_change IS NULL 
  OR phone_change_token IS NULL 
  OR reauthentication_token IS NULL 
  OR email_change_token_current IS NULL
  OR is_sso_user IS NULL 
  OR is_anonymous IS NULL;


-- 4. ENSURE DEFAULT VALUES ON auth.users FOR FUTURE RESILIENCE
-- Ensures raw SQL or triggers cannot leave these columns as NULL
DO $$
BEGIN
  ALTER TABLE auth.users ALTER COLUMN confirmation_token SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN recovery_token SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN email_change_token_new SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN email_change SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN phone_change SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN phone_change_token SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN reauthentication_token SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN email_change_token_current SET DEFAULT '';
  ALTER TABLE auth.users ALTER COLUMN is_sso_user SET DEFAULT false;
  ALTER TABLE auth.users ALTER COLUMN is_anonymous SET DEFAULT false;
EXCEPTION
  WHEN OTHERS THEN
    -- In hosted Supabase, modifying auth.users defaults may require superuser;
    -- the UPDATE statement above already normalizes existing records.
    NULL;
END $$;
