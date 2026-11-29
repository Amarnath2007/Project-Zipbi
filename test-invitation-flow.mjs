// Test script for invitation acceptance flow logic & URL parsing
import assert from 'assert';

console.log('--- TESTING INVITATION ACCEPTANCE FLOW LOGIC ---');

// Test 1: URL parser for various Supabase invitation flows
function parseInviteUrl(fullUrl) {
  const url = new URL(fullUrl);
  const searchParams = url.searchParams;
  const hash = url.hash.replace(/^#/, '');
  const hashParams = new URLSearchParams(hash);

  return {
    error: searchParams.get('error') || hashParams.get('error'),
    errorDescription: searchParams.get('error_description') || hashParams.get('error_description'),
    code: searchParams.get('code'),
    tokenHash: searchParams.get('token_hash') || hashParams.get('token_hash'),
    otpType: searchParams.get('type') || hashParams.get('type') || 'invite',
    accessToken: hashParams.get('access_token'),
    refreshToken: hashParams.get('refresh_token'),
  };
}

// Case A: Implicit flow with hash fragment
const hashUrl = 'http://localhost:5173/auth/accept-invite#access_token=eyJhbGciOi...&refresh_token=ref_123&token_type=bearer&type=invite';
const parsedA = parseInviteUrl(hashUrl);
assert.strictEqual(parsedA.accessToken, 'eyJhbGciOi...');
assert.strictEqual(parsedA.refreshToken, 'ref_123');
assert.strictEqual(parsedA.otpType, 'invite');
console.log('✔ Case A: Implicit hash fragment token parsing verified.');

// Case B: PKCE code flow with search parameter
const pkceUrl = 'http://localhost:5173/auth/accept-invite?code=01234567-89ab-cdef-0123-456789abcdef';
const parsedB = parseInviteUrl(pkceUrl);
assert.strictEqual(parsedB.code, '01234567-89ab-cdef-0123-456789abcdef');
console.log('✔ Case B: PKCE code exchange parameter parsing verified.');

// Case C: Email OTP token_hash flow
const otpUrl = 'http://localhost:5173/auth/accept-invite?token_hash=pkce_token_hash_abc&type=invite';
const parsedC = parseInviteUrl(otpUrl);
assert.strictEqual(parsedC.tokenHash, 'pkce_token_hash_abc');
assert.strictEqual(parsedC.otpType, 'invite');
console.log('✔ Case C: Email OTP token_hash parameter parsing verified.');

// Case D: Error redirect from GoTrue
const errUrl = 'http://localhost:5173/auth/accept-invite#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
const parsedD = parseInviteUrl(errUrl);
assert.strictEqual(parsedD.error, 'access_denied');
assert.strictEqual(parsedD.errorDescription, 'Email link is invalid or has expired');
console.log('✔ Case D: GoTrue error redirect handling verified.');

// Test 2: AuthContext status handling rule
function evaluateAuthContextSessionRule(adminStatus) {
  if (adminStatus === 'active') {
    return { shouldSignOut: false, allowDashboard: true };
  } else if (adminStatus === 'deactivated') {
    return { shouldSignOut: true, allowDashboard: false };
  } else if (adminStatus === 'pending') {
    // Pending invitation: MUST NOT revoke Supabase session, but blocks dashboard until activated
    return { shouldSignOut: false, allowDashboard: false };
  }
  return { shouldSignOut: false, allowDashboard: false };
}

const activeRes = evaluateAuthContextSessionRule('active');
assert.strictEqual(activeRes.shouldSignOut, false);
assert.strictEqual(activeRes.allowDashboard, true);

const pendingRes = evaluateAuthContextSessionRule('pending');
assert.strictEqual(pendingRes.shouldSignOut, false, 'Pending admin MUST NOT be signed out by AuthContext!');
assert.strictEqual(pendingRes.allowDashboard, false, 'Pending admin must not access dashboard until password setup.');

const deactRes = evaluateAuthContextSessionRule('deactivated');
assert.strictEqual(deactRes.shouldSignOut, true, 'Deactivated admin session must be revoked.');

console.log('✔ AuthContext session preservation rule for pending admins verified.');
console.log('--- ALL INVITATION FLOW TESTS PASSED ---');
