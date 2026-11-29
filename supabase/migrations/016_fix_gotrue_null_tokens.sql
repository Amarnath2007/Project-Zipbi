-- ==============================================================================
-- IMMEDIATE FIX FOR SUPABASE AUTH: "Database error querying schema"
-- ==============================================================================
-- Cause:
-- Supabase Auth (GoTrue daemon) fails when scanning auth.users rows if any token
-- column is NULL instead of an empty string ('').
-- Running this script immediately heals all existing users in auth.users.
-- ==============================================================================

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

-- Confirm fix status
SELECT id, email, role, confirmation_token, recovery_token, email_change
FROM auth.users;
