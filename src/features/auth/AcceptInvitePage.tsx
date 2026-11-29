import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { MapPin, Lock, CheckCircle, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { supabase, zipbiApi, setSessionUser } from '@/lib/supabase/client';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';

export const AcceptInvitePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(true);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    async function handleAuthVerification() {
      try {
        // 1. Inspect URL search params for error or code
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

        // Check for error parameters (e.g., otp_expired or access_denied)
        const errorDesc = searchParams.get('error_description') || hashParams.get('error_description');
        const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
        const errParam = searchParams.get('error') || hashParams.get('error');

        if (errorDesc || errorCode || errParam) {
          const readableError = errorDesc?.replace(/\+/g, ' ') || 'This invitation link is invalid or has expired.';
          setError(readableError);
          setIsVerifying(false);
          return;
        }

        // Check for PKCE exchange code
        const code = searchParams.get('code');
        if (code) {
          const { data: codeData, error: codeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (codeErr) {
            console.error('Error exchanging code for session:', codeErr);
            setError(codeErr.message);
            setIsVerifying(false);
            return;
          }
          if (codeData?.session?.user) {
            setEmail(codeData.session.user.email || '');
            setFullName(codeData.session.user.user_metadata?.full_name || '');
            setUserId(codeData.session.user.id);
            setIsVerifying(false);
            return;
          }
        }

        // 2. Check current Supabase Auth session
        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) {
          console.error('Session error:', sessionErr);
        }

        if (session?.user) {
          setEmail(session.user.email || '');
          setFullName(session.user.user_metadata?.full_name || '');
          setUserId(session.user.id);
          setIsVerifying(false);
          return;
        }

        // 3. Fallback: listen for auth state changes (in case hash processing is in flight)
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
          if (session?.user) {
            setEmail(session.user.email || '');
            setFullName(session.user.user_metadata?.full_name || '');
            setUserId(session.user.id);
            setIsVerifying(false);
          }
        });

        // Set a timeout to finish verifying if no session arrives within 3 seconds
        const timer = setTimeout(() => {
          setIsVerifying((prev) => {
            if (prev) {
              // If still no session detected, inform user
              if (!email) {
                setError('No active invitation session found. Please click the invitation link received in your email.');
              }
              return false;
            }
            return false;
          });
          subscription.unsubscribe();
        }, 2500);

        return () => {
          clearTimeout(timer);
          subscription.unsubscribe();
        };
      } catch (err: any) {
        console.error('Verification error:', err);
        setError(err.message || 'Failed to verify invitation.');
        setIsVerifying(false);
      }
    }

    handleAuthVerification();
  }, []);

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

    try {
      setIsLoading(true);
      setError(null);

      // 1. Set password in Supabase Auth
      const { data, error: authError } = await supabase.auth.updateUser({
        password,
        data: {
          full_name: fullName.trim(),
          role: 'ADMIN',
        }
      });

      if (authError) throw authError;

      const activeUserId = data.user?.id || userId;

      // 2. Mark admin profile as active using secure accept_admin_invitation RPC
      let activatedAdmin: any = null;
      try {
        const rpcResult = await zipbiApi.acceptAdminInvitation();
        if (rpcResult && rpcResult.success === false) {
          throw new Error(rpcResult.error || 'Failed to activate administrator profile.');
        }
      } catch (activationErr) {
        console.warn('RPC activation fallback attempt:', activationErr);
        if (activeUserId) {
          await supabase
            .from('admins')
            .update({
              full_name: fullName.trim(),
              status: 'active',
              invitation_accepted_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', activeUserId);
        }
      }

      if (activeUserId) {
        const { data: adminRecord } = await supabase
          .from('admins')
          .select('*')
          .eq('id', activeUserId)
          .maybeSingle();

        if (adminRecord) {
          setSessionUser(adminRecord);
        }
      }

      setIsSuccess(true);

      // 3. Short celebration delay before navigating into Normal Admin workspace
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
        {/* Brand Logo Pin */}
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 shadow-xs mb-3">
          <div className="w-6 h-6 rounded-full bg-teal-700 flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-white" />
          </div>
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
                placeholder="e.g. Amarnath B"
                required
                className="w-full text-xs border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Set Account Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                required
                className="w-full text-xs border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                required
                className="w-full text-xs border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10"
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
              isLoading={isLoading}
              className="w-full justify-center bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold py-3 rounded-xl mt-2 shadow-xs transition-colors"
            >
              Activate Account & Enter Workspace
            </Button>
          </form>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>Secured by Supabase Auth</span>
          </div>
        </Card>
      </div>
    </div>
  );
};
