import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, AlertCircle, ShieldCheck } from 'lucide-react';
import { supabase, zipbiApi, setSessionUser } from '@/lib/supabase/client';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { PasswordInput } from '@/components/shared/PasswordInput';

export const AcceptInvitePage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshAdminSession } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(true);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isAlreadyActive, setIsAlreadyActive] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function handleAuthVerification() {
      try {
        // 1. Inspect URL parameters across both search and hash fragments
        const searchParams = new URLSearchParams(window.location.search);
        const hash = window.location.hash.replace(/^#/, '');
        const hashParams = new URLSearchParams(hash);

        // Check for error parameters returned from Supabase Auth redirect
        const errorDesc = searchParams.get('error_description') || hashParams.get('error_description');
        const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
        const errParam = searchParams.get('error') || hashParams.get('error');

        if (errorDesc || errorCode || errParam) {
          const readableError = errorDesc?.replace(/\+/g, ' ') || 'This invitation link is invalid or has expired.';
          if (isMounted) {
            setError(readableError);
            setIsVerifying(false);
          }
          return;
        }

        // 2. Handle OTP token_hash flow (if verifyOtp is required)
        const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
        const otpType = (searchParams.get('type') || hashParams.get('type') || 'invite') as any;
        if (tokenHash) {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (otpErr) {
            console.warn('verifyOtp error:', otpErr);
          }
        }

        // 3. Handle PKCE code flow (if code exchange needed and session not yet established)
        const code = searchParams.get('code');
        if (code) {
          const { data: { session: currentSession } } = await supabase.auth.getSession();
          if (!currentSession) {
            const { error: codeErr } = await supabase.auth.exchangeCodeForSession(code);
            if (codeErr) {
              console.warn('exchangeCodeForSession warning:', codeErr);
            }
          }
        }

        // 4. Handle direct tokens in hash (#access_token=...&refresh_token=...)
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken) {
          const { data: { session: existingSession } } = await supabase.auth.getSession();
          if (!existingSession) {
            const { error: setSessionErr } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken || '',
            });
            if (setSessionErr) {
              console.warn('setSession error:', setSessionErr);
            }
          }
        }

        // Helper to evaluate session and admin profile
        const processSessionUser = async (sessionUser: any): Promise<boolean> => {
          if (!sessionUser) return false;

          const userEmail = sessionUser.email || '';
          const userUid = sessionUser.id;

          // Look up public.admins profile
          let { data: adminRecord } = await supabase
            .from('admins')
            .select('*')
            .eq('id', userUid)
            .maybeSingle();

          if (!adminRecord && userEmail) {
            const { data: byEmail } = await supabase
              .from('admins')
              .select('*')
              .ilike('email', userEmail)
              .maybeSingle();

            if (byEmail) {
              // Ensure public.admins.id matches auth.users.id
              await supabase
                .from('admins')
                .update({ id: userUid })
                .eq('email', byEmail.email);
              adminRecord = { ...byEmail, id: userUid };
            }
          }

          if (isMounted) {
            setEmail(userEmail);
            setFullName(adminRecord?.full_name || sessionUser.user_metadata?.full_name || '');

            if (adminRecord?.status === 'active') {
              setIsAlreadyActive(true);
              setIsVerifying(false);
              // Cleanly sync auth session and redirect
              if (refreshAdminSession) await refreshAdminSession();
              setTimeout(() => {
                if (isMounted) navigate('/admin/home', { replace: true });
              }, 1500);
              return true;
            }

            if (adminRecord?.status === 'deactivated') {
              setError('This administrator account has been deactivated. Please contact your Super Admin.');
              setIsVerifying(false);
              return true;
            }

            setIsVerifying(false);
          }
          return true;
        };

        // 5. Check if session is already established
        const { data: { session: activeSession } } = await supabase.auth.getSession();
        if (activeSession?.user) {
          const handled = await processSessionUser(activeSession.user);
          if (handled) return;
        }

        // 6. Asynchronous wait for onAuthStateChange (for in-flight token/code resolution)
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (session?.user && isMounted) {
            await processSessionUser(session.user);
          }
        });

        // Timeout fallback: if no session detected after 3.5 seconds
        const timeoutId = setTimeout(() => {
          if (isMounted) {
            setIsVerifying((prev) => {
              if (prev) {
                setError('No active invitation session found. Please click the invitation link received in your email.');
                return false;
              }
              return false;
            });
          }
          subscription.unsubscribe();
        }, 3500);

        return () => {
          isMounted = false;
          clearTimeout(timeoutId);
          subscription.unsubscribe();
        };
      } catch (err: any) {
        console.error('Invitation verification error:', err);
        if (isMounted) {
          setError(err.message || 'Failed to verify invitation.');
          setIsVerifying(false);
        }
      }
    }

    handleAuthVerification();
  }, [navigate, refreshAdminSession]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!fullName.trim()) {
      setError('Please provide your full name.');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // 1. Verify active session exists before proceeding
      let { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        // Attempt token refresh if session is transient
        const { data: refreshData } = await supabase.auth.refreshSession();
        session = refreshData?.session || null;
      }

      if (!session?.user) {
        throw new Error('Your invitation session has expired or is invalid. Please open the link in your invitation email again.');
      }

      const activeUserId = session.user.id;

      // 2. Set password & metadata in Supabase Auth
      const { error: authError } = await supabase.auth.updateUser({
        password,
        data: {
          full_name: fullName.trim(),
          role: 'ADMIN',
        }
      });

      if (authError) throw authError;

      // 3. Activate administrator account via secure accept_admin_invitation RPC
      let activationSuccess = false;
      try {
        const rpcResult = await zipbiApi.acceptAdminInvitation();
        if (rpcResult && rpcResult.success !== false) {
          activationSuccess = true;
        }
      } catch (activationErr) {
        console.warn('accept_admin_invitation RPC attempt:', activationErr);
      }

      // Fallback: direct update if RPC is pending/transitioning
      if (!activationSuccess) {
        const { error: updateErr } = await supabase
          .from('admins')
          .update({
            full_name: fullName.trim(),
            status: 'active',
            invitation_accepted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', activeUserId);

        if (updateErr) {
          console.error('Direct admin activation error:', updateErr);
          throw new Error('Could not update admin account status. Please contact Super Admin.');
        }
      }

      // 4. Update session user in AuthContext and localStorage
      const { data: activatedAdmin } = await supabase
        .from('admins')
        .select('*')
        .eq('id', activeUserId)
        .maybeSingle();

      if (activatedAdmin) {
        setSessionUser(activatedAdmin);
      }

      if (refreshAdminSession) {
        await refreshAdminSession();
      }

      setIsSuccess(true);

      // 5. Short celebration transition before navigating to Normal Admin workspace
      setTimeout(() => {
        navigate('/admin/home', { replace: true });
      }, 1200);
    } catch (err: any) {
      console.error('Activation error:', err);
      setError(err.message || 'Failed to activate account. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isVerifying) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC]">
        <div className="w-10 h-10 border-3 border-teal-600 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs font-semibold text-slate-500 tracking-wide uppercase">
          Verifying your ZipBi invitation...
        </p>
      </div>
    );
  }

  if (isAlreadyActive) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 mx-auto mb-4 shadow-sm">
            <CheckCircle className="w-7 h-7 text-teal-600" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Account Already Active
          </h1>
          <p className="text-xs text-slate-500 mt-2">
            Your invitation has already been accepted, {fullName || 'Admin'}. Loading your workspace...
          </p>
          <div className="mt-6">
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/admin/home', { replace: true })}
              className="w-full text-xs"
            >
              Enter Admin Workspace
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 mx-auto mb-4 shadow-sm animate-bounce">
            <CheckCircle className="w-7 h-7 text-teal-600" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Account Activated!
          </h1>
          <p className="text-xs text-slate-500 mt-2">
            Welcome to the team, {fullName || 'Admin'}. Loading your workspace...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Official Brand Logo */}
        <div className="inline-flex items-center justify-center mb-3">
          <img
            src="/zipbi-icon-transparent.png"
            alt="ZipBi Logo"
            className="w-14 h-14 object-contain"
          />
        </div>

        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          Welcome to ZipBi
        </h1>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Activate your café scout account to start discovering and contributing local Coimbatore listings.
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="p-6 sm:p-8 space-y-4 shadow-md border-slate-200/80">
          <form onSubmit={handleActivate} className="space-y-4">
            {email && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Invited Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  disabled
                  className="w-full text-xs bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-slate-600 font-medium cursor-not-allowed"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Your Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Sadhana Shree A"
                required
                className="w-full text-xs border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Set Account Password
              </label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Confirm Password
              </label>
              <PasswordInput
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                required
              />
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <span className="font-semibold block">Invitation Issue:</span>
                  {error}
                </div>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full text-xs font-bold shadow-md shadow-teal-700/20"
              disabled={isLoading || !email}
            >
              {isLoading ? (
                <div className="flex items-center justify-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Activating Profile...</span>
                </div>
              ) : (
                'Activate Account & Enter Workspace'
              )}
            </Button>
          </form>

          <div className="pt-2 text-center">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              Verified Invitation • ZipBi Security Framework
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
};
