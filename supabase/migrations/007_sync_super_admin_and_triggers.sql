-- ==============================================================================
-- ZIPBI: SUPER ADMIN AUTO-SYNC TRIGGER & SELF-READ RLS POLICY
-- Migration: 007_sync_super_admin_and_triggers.sql
-- ==============================================================================

-- 1. Ensure authenticated users can always read their own admin profile
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'admins' AND policyname = 'Users can view own admin profile'
  ) THEN
    CREATE POLICY "Users can view own admin profile"
    ON public.admins
    FOR SELECT
    TO authenticated
    USING (id = auth.uid());
  END IF;
END $$;

-- 2. Link amarnath@zipbi.in from auth.users to public.admins
INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
SELECT 
  id, 
  email, 
  COALESCE(raw_user_meta_data->>'full_name', 'Amarnath B'), 
  'SUPER_ADMIN', 
  'active',
  now(),
  now()
FROM auth.users
WHERE email = 'amarnath@zipbi.in'
ON CONFLICT (email) DO UPDATE
SET 
  id = EXCLUDED.id,
  full_name = 'Amarnath B',
  role = 'SUPER_ADMIN',
  status = 'active',
  updated_at = now();

-- 3. Automatic trigger: syncs auth.users to public.admins whenever created or updated
CREATE OR REPLACE FUNCTION public.handle_admin_auth_user_sync()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.email = 'amarnath@zipbi.in' OR NEW.raw_user_meta_data->>'role' = 'SUPER_ADMIN' THEN
    INSERT INTO public.admins (id, email, full_name, role, status, created_at, updated_at)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', 'Amarnath B'),
      'SUPER_ADMIN',
      'active',
      now(),
      now()
    )
    ON CONFLICT (email) DO UPDATE
    SET 
      id = EXCLUDED.id,
      role = 'SUPER_ADMIN',
      status = 'active',
      updated_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_sync_admin_auth_user ON auth.users;
CREATE TRIGGER trg_sync_admin_auth_user
AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_admin_auth_user_sync();
