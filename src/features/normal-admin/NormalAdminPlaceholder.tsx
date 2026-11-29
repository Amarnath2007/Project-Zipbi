import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Lock, ArrowLeft, LogOut, ExternalLink, CheckCircle } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';

export const NormalAdminPlaceholder: React.FC = () => {
  const { user, role, logout, switchUserForTesting } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-xl space-y-6">
        {/* Branding */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 border border-teal-200/80 mb-3 shadow-xs">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Normal Admin Workspace Scaffold
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Reserved route namespace: <code className="bg-slate-200/70 px-1.5 py-0.5 rounded text-slate-800 font-mono">/admin</code>
          </p>
        </div>

        {/* Card */}
        <Card className="p-6 space-y-5 border-slate-200 shadow-md">
          {/* User identity pill */}
          <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center border border-indigo-200">
                {user?.full_name ? user.full_name[0] : 'A'}
              </div>
              <div>
                <div className="font-bold text-xs text-slate-900">{user?.full_name || 'Admin'}</div>
                <div className="text-[11px] text-slate-400">{user?.email}</div>
              </div>
            </div>
            <Badge variant={role || 'ADMIN'} />
          </div>

          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl text-teal-900 flex items-start gap-2.5">
              <CheckCircle className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <strong>Phase 1 Technical Foundation Ready:</strong> Role-aware routing, session guards, and Supabase RLS isolation have been established.
              </div>
            </div>

            <p>
              As specified in the project roadmap, the full Normal Admin application (Field Ambassador submission wizard, draft manager, and mobile intake workflows) will be built in Phase 2.
            </p>

            <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl text-amber-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>Access Control Enforced:</span>
              </div>
              <p className="text-[11px] text-amber-800">
                Accounts with role <code>ADMIN</code> are strictly restricted from accessing <code>/super-admin/*</code> routes. Attempts to navigate to Super Admin endpoints will redirect back to this workspace.
              </p>
            </div>
          </div>

          {/* Quick actions for testing */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                switchUserForTesting('admin-super-amarnath');
                navigate('/super-admin/overview');
              }}
              className="w-full sm:w-auto"
            >
              Switch to Super Admin
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              icon={<LogOut className="w-4 h-4" />}
              className="text-slate-500 hover:text-rose-600 w-full sm:w-auto"
            >
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};
