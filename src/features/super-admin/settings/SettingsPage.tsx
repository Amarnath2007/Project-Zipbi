import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, 
  Lock, 
  Building, 
  MapPin, 
  LogOut, 
  Check, 
  ShieldCheck, 
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { zipbiApi, setSessionUser } from '@/lib/supabase/client';
import { Admin } from '@/types';

export const SettingsPage: React.FC = () => {
  const { user, role, logout, switchUserForTesting } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'account' | 'platform' | 'developer'>('account');
  const [admins, setAdmins] = useState<Admin[]>([]);

  // Account form
  const [fullName, setFullName] = useState(user?.full_name || 'Amarnath');
  const [isSaved, setIsSaved] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  useEffect(() => {
    zipbiApi.getAdmins().then(setAdmins);
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const updated = { ...user, full_name: fullName };
    setSessionUser(updated);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword !== confirmPassword) {
      alert('Passwords do not match');
      return;
    }
    setPasswordSuccess(true);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTimeout(() => setPasswordSuccess(false), 3000);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Settings</h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Manage your Super Admin account preferences and platform configuration.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200/90 pb-px">
        <button
          onClick={() => setActiveTab('account')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'account'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="w-4 h-4" />
          <span>My Account</span>
        </button>

        <button
          onClick={() => setActiveTab('platform')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'platform'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Platform Information</span>
        </button>

        <button
          onClick={() => setActiveTab('developer')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'developer'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-teal-600" />
          <span>Role Testing & QA</span>
        </button>
      </div>

      {/* TAB 1: MY ACCOUNT */}
      {activeTab === 'account' && (
        <div className="space-y-6 animate-fade-in">
          {/* Profile Card */}
          <Card className="p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-4">
              Profile Information
            </h3>

            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user?.email || 'amarnath@zipbi.in'}
                  className="w-full text-xs bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2 text-slate-500 cursor-not-allowed"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Email is locked to primary administrator credentials.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Administrative Role
                </label>
                <div className="flex items-center gap-2">
                  <Badge variant={role || 'SUPER_ADMIN'} />
                  <span className="text-xs text-slate-500 font-medium">Platform Owner (Full Access)</span>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <Button type="submit" size="sm">
                  Save Changes
                </Button>
                {isSaved && (
                  <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved successfully!</span>
                  </span>
                )}
              </div>
            </form>
          </Card>

          {/* Password Management */}
          <Card className="p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500" />
              <span>Password & Security</span>
            </h3>

            <form onSubmit={handleUpdatePassword} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <Button type="submit" variant="secondary" size="sm">
                  Update Password
                </Button>
                {passwordSuccess && (
                  <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Password updated!</span>
                  </span>
                )}
              </div>
            </form>
          </Card>

          {/* Session Logout */}
          <Card className="p-6 border-rose-200 bg-rose-50/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="text-xs font-bold text-rose-800 uppercase tracking-wide">
                Terminate Session
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Log out of the ZipBi Super Admin Administration Portal on this device.
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={handleLogout}
              icon={<LogOut className="w-4 h-4" />}
            >
              Log Out
            </Button>
          </Card>
        </div>
      )}

      {/* TAB 2: PLATFORM INFORMATION */}
      {activeTab === 'platform' && (
        <div className="space-y-6 animate-fade-in max-w-3xl">
          <Card className="p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              ZipBi Platform Specification
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 font-semibold block mb-0.5">Platform Name</span>
                <span className="font-bold text-slate-900 text-sm">ZipBi</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 font-semibold block mb-0.5">Operating City</span>
                <span className="font-bold text-slate-900 text-sm flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-600" />
                  <span>Coimbatore, Tamil Nadu</span>
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 font-semibold block mb-0.5">Application Scope</span>
                <span className="font-bold text-slate-900">Phase 1: Super Admin Console</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 font-semibold block mb-0.5">Database Backend</span>
                <span className="font-bold text-slate-900">Supabase PostgreSQL + RLS</span>
              </div>
            </div>

            <div className="pt-2 text-xs text-slate-500 leading-relaxed space-y-2">
              <p>
                ZipBi is a local café discovery and ordering platform initially launching in Coimbatore, Tamil Nadu.
              </p>
              <p>
                Phase 1 focuses on directory verification, high-fidelity business catalog curation, review queues, and administrative access control. Future phases will integrate consumer apps, table QR ordering, merchant POS, and live kitchen management.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: DEVELOPER TESTING & QA */}
      {activeTab === 'developer' && (
        <div className="space-y-6 animate-fade-in max-w-3xl">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Role-Based Authentication & Guard Testing
              </h3>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Use this switchboard to test how the application responds when switching between <strong>SUPER_ADMIN</strong> and a limited <strong>ADMIN</strong> account.
            </p>

            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wide block">
                Simulate Logged-in Identity:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {admins.map((adm) => {
                  const isCurrent = user?.id === adm.id;
                  return (
                    <button
                      key={adm.id}
                      type="button"
                      onClick={() => switchUserForTesting(adm.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between ${
                        isCurrent
                          ? 'border-teal-600 bg-teal-50/70 shadow-xs ring-2 ring-teal-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <span>{adm.full_name}</span>
                          {isCurrent && <Check className="w-3.5 h-3.5 text-teal-600" />}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{adm.email}</div>
                      </div>
                      <Badge variant={adm.role} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Connected directly to Supabase PostgreSQL database
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.reload();
                }}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Reload Data
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
