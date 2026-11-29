import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  BarChart2, 
  Lock, 
  HelpCircle, 
  LogOut, 
  ChevronRight, 
  ShieldCheck, 
  Check, 
  AlertCircle,
  X,
  Mail,
  Calendar,
  Sparkles
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { zipbiApi, supabase } from '@/lib/supabase/client';
import { NormalAdminMetrics } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { formatDate } from '@/lib/utils/formatters';

export const NormalAdminProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState<NormalAdminMetrics>({
    published: 0,
    under_review: 0,
    drafts: 0,
    monthly_position: 4,
    total_published_all_time: 0,
  });

  // Password modal state
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ success?: string; error?: string } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Guidelines modal state
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);

  // Contribution modal state
  const [isContributionModalOpen, setIsContributionModalOpen] = useState(false);

  useEffect(() => {
    if (user?.id) {
      zipbiApi.getNormalAdminStats(user.id).then(setMetrics);
    }
  }, [user?.id]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPasswordStatus({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ error: 'Passwords do not match.' });
      return;
    }

    try {
      setIsChangingPassword(true);
      setPasswordStatus(null);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setPasswordStatus({ success: 'Password updated successfully!' });
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordStatus(null);
        setNewPassword('');
        setConfirmPassword('');
      }, 1500);
    } catch (err: any) {
      setPasswordStatus({ error: err.message || 'Failed to update password.' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="space-y-5 max-w-md mx-auto pb-10">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/admin/home')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors p-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Profile</span>
        </button>
      </div>

      {/* Profile Card (Matches Mockup 10) */}
      <Card className="p-5 flex items-center gap-4 bg-white border border-slate-200/80 shadow-xs">
        <div className="w-16 h-16 rounded-full bg-[#0D9488] text-white flex items-center justify-center font-black text-2xl shadow-sm shrink-0">
          {user?.full_name ? user.full_name[0].toUpperCase() : 'A'}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900 truncate">
              {user?.full_name || 'Admin'}
            </h2>
          </div>
          <span className="inline-block text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full mt-0.5">
            Admin
          </span>
          <p className="text-xs text-slate-400 mt-1 truncate">
            {user?.email || 'admin@zipbi.in'}
          </p>
        </div>
      </Card>

      {/* Menu Actions (Matches Mockup 10) */}
      <Card className="p-2 divide-y divide-slate-100">
        {/* My Contribution */}
        <div
          onClick={() => setIsContributionModalOpen(true)}
          className="p-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors rounded-xl group"
        >
          <div className="flex items-center gap-3">
            <BarChart2 className="w-4 h-4 text-slate-600 group-hover:text-teal-600" />
            <span className="text-xs font-bold text-slate-800">My Contribution</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors" />
        </div>

        {/* Change Password */}
        <div
          onClick={() => setIsPasswordModalOpen(true)}
          className="p-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors rounded-xl group"
        >
          <div className="flex items-center gap-3">
            <Lock className="w-4 h-4 text-slate-600 group-hover:text-teal-600" />
            <span className="text-xs font-bold text-slate-800">Change Password</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors" />
        </div>

        {/* Help & Guidelines */}
        <div
          onClick={() => setIsGuidelinesOpen(true)}
          className="p-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors rounded-xl group"
        >
          <div className="flex items-center gap-3">
            <HelpCircle className="w-4 h-4 text-slate-600 group-hover:text-teal-600" />
            <span className="text-xs font-bold text-slate-800">Help & Guidelines</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors" />
        </div>

        {/* Logout (Red Text) */}
        <div
          onClick={handleLogout}
          className="p-3 flex items-center justify-between hover:bg-rose-50/60 cursor-pointer transition-colors rounded-xl group"
        >
          <div className="flex items-center gap-3 text-rose-600">
            <LogOut className="w-4 h-4" />
            <span className="text-xs font-bold">Logout</span>
          </div>
        </div>
      </Card>

      {/* Footer Version Info */}
      <div className="text-center pt-4">
        <p className="text-[11px] text-slate-400 font-medium">
          ZipBi Admin v1.0.0
        </p>
      </div>

      {/* ========================================================================= */}
      {/* CONTRIBUTION STATS MODAL                                                 */}
      {/* ========================================================================= */}
      {isContributionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">My Contribution Summary</h3>
              <button
                onClick={() => setIsContributionModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                <span className="text-xl font-black text-emerald-700 block">{metrics.published}</span>
                <span className="text-[11px] font-semibold text-emerald-800">Published Listings</span>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                <span className="text-xl font-black text-amber-700 block">{metrics.under_review}</span>
                <span className="text-[11px] font-semibold text-amber-800">Under Review</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-xl font-black text-slate-700 block">{metrics.drafts}</span>
                <span className="text-[11px] font-semibold text-slate-600">Active Drafts</span>
              </div>

              <div className="p-3 bg-teal-50 rounded-xl border border-teal-100">
                <span className="text-xl font-black text-teal-700 block">#{metrics.monthly_position}</span>
                <span className="text-[11px] font-semibold text-teal-800">Monthly Rank</span>
              </div>
            </div>

            <Button
              onClick={() => setIsContributionModalOpen(false)}
              variant="secondary"
              size="md"
              className="w-full justify-center rounded-xl"
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CHANGE PASSWORD MODAL                                                    */}
      {/* ========================================================================= */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Change Password</h3>
              <button
                onClick={() => setIsPasswordModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  required
                  className="w-full text-xs border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  className="w-full text-xs border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:border-teal-500"
                />
              </div>

              {passwordStatus?.error && (
                <p className="text-xs text-rose-500 font-semibold">{passwordStatus.error}</p>
              )}

              {passwordStatus?.success && (
                <p className="text-xs text-emerald-600 font-semibold">{passwordStatus.success}</p>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  variant="secondary"
                  size="md"
                  className="flex-1 justify-center rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isChangingPassword}
                  className="flex-1 justify-center bg-[#0D9488] text-white font-bold rounded-xl"
                >
                  Update
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* GUIDELINES MODAL                                                         */}
      {/* ========================================================================= */}
      {isGuidelinesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Café Scout Guidelines</h3>
              <button
                onClick={() => setIsGuidelinesOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed max-h-72 overflow-y-auto">
              <p>• <b>Verify Storefront:</b> Take a clear photo of the café entrance or coffee bar.</p>
              <p>• <b>Location Sharing:</b> Use Google Maps share link to ensure the marker is placed correctly on our city map.</p>
              <p>• <b>Menu Accuracy:</b> Include standard price ranges and popular items.</p>
              <p>• <b>Review Notes:</b> If changes are requested by Super Admin, you can tap "Edit & Resubmit" to update the listing instantly.</p>
            </div>

            <Button
              onClick={() => setIsGuidelinesOpen(false)}
              variant="primary"
              size="md"
              className="w-full justify-center bg-[#0D9488] text-white rounded-xl"
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
