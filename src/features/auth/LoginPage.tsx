import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Shield, Lock, Mail, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from './AuthContext';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';

export const LoginPage: React.FC = () => {
  const { login, isAuthenticated, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // If already authenticated, redirect
  React.useEffect(() => {
    if (isAuthenticated) {
      if (role === 'SUPER_ADMIN') {
        navigate('/super-admin/overview', { replace: true });
      } else {
        navigate('/admin/home', { replace: true });
      }
    }
  }, [isAuthenticated, role, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage(null);
      const res = await login(email.trim(), password);
      if (!res.success) {
        setErrorMessage(res.error || 'Authentication failed. Please verify credentials.');
      } else {
        // Redirection handled by AuthContext and useEffect
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickLogin = async (targetEmail: string) => {
    setEmail(targetEmail);
    setIsLoading(true);
    setErrorMessage(null);
    const pwd = targetEmail.includes('super') || targetEmail.includes('amarnath')
      ? 'Zipbi@SuperAdmin2026!'
      : 'Zipbi@Admin2026!';
    setPassword(pwd);
    const res = await login(targetEmail, pwd);
    setIsLoading(false);
    if (!res.success) {
      setErrorMessage(res.error || 'Quick login failed. Please ensure migration 005 has been executed.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Brand Logo Pin matching screenshot */}
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 shadow-xs mb-3">
          <div className="w-6 h-6 rounded-full bg-teal-700 flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-white" />
          </div>
        </div>

        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          ZipBi Admin Console
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Sign in to access platform management and verified listings
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <Card className="p-8 space-y-6 shadow-md border-slate-200">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="admin@zipbi.in"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10"
                />
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full bg-teal-700 hover:bg-teal-800 font-semibold"
              isLoading={isLoading}
            >
              Sign In to Console
            </Button>
          </form>

          {/* Quick Demo Logins for Reviewers & Testing */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <span className="block text-center text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              One-Click Role Demonstration
            </span>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('amarnath@zipbi.in')}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-teal-200/90 bg-teal-50/60 hover:bg-teal-100/70 text-left transition-colors group"
              >
                <div>
                  <div className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                    <span>Super Admin Login</span>
                    <span className="text-[10px] bg-teal-200/80 text-teal-800 px-1.5 py-0.5 rounded font-semibold">Platform Owner</span>
                  </div>
                  <div className="text-[11px] text-teal-700/80 mt-0.5">amarnath@zipbi.in</div>
                </div>
                <ArrowRight className="w-4 h-4 text-teal-600 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('admin.a@zipbi.in')}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left transition-colors group"
              >
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span>Normal Admin Login</span>
                    <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-semibold">Limited Role</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">admin.a@zipbi.in</div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
