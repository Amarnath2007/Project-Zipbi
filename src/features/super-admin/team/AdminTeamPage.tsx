import React, { useState, useEffect, useCallback } from 'react';
import { 
  Users, 
  Trophy, 
  UserPlus, 
  Eye, 
  UserX, 
  UserCheck, 
  AlertCircle
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { useSyncListener } from '@/lib/hooks/useSyncListener';
import { Admin, TopContributor, Business } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { Modal } from '@/components/shared/Modal';
import { TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { formatDate } from '@/lib/utils/formatters';

export const AdminTeamPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'admins' | 'leaderboard'>('admins');
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [leaderboard, setLeaderboard] = useState<TopContributor[]>([]);
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<'week' | 'month' | 'all'>('month');
  const [isLoading, setIsLoading] = useState(true);

  // Invite Admin Modal State
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    full_name: '',
    email: '',
    role: 'ADMIN' as 'ADMIN' | 'SUPER_ADMIN',
  });
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [isInviting, setIsInviting] = useState(false);

  // Admin Profile Modal State
  const [selectedAdmin, setSelectedAdmin] = useState<Admin | null>(null);
  const [adminContributions, setAdminContributions] = useState<Business[]>([]);
  const [isProfileLoading, setIsProfileLoading] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [adminList, lb] = await Promise.all([
        zipbiApi.getAdmins(),
        zipbiApi.getTopContributors(leaderboardPeriod),
      ]);
      setAdmins(adminList);
      setLeaderboard(lb);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [leaderboardPeriod]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Live real-time & cross-tab synchronization listener
  useSyncListener(fetchData);

  // Handle Invite Admin
  const handleInviteAdmin = async () => {
    if (!inviteForm.full_name.trim() || !inviteForm.email.trim()) {
      setInviteError('Please fill in both name and email.');
      return;
    }

    try {
      setIsInviting(true);
      setInviteError(null);
      await zipbiApi.inviteNormalAdmin({
        full_name: inviteForm.full_name.trim(),
        email: inviteForm.email.trim(),
      });

      setIsInviteModalOpen(false);
      setInviteForm({ full_name: '', email: '', role: 'ADMIN' });
      fetchData();
    } catch (err: any) {
      setInviteError(err.message || 'Failed to send admin invitation.');
    } finally {
      setIsInviting(false);
    }
  };

  // Resend Pending Invitation
  const handleResendInvite = async (email: string) => {
    try {
      await zipbiApi.resendInvitation(email);
      alert(`Invitation resent to ${email}`);
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to resend invitation');
    }
  };

  // Revoke Pending Invitation
  const handleRevokeInvite = async (adminId: string) => {
    if (!confirm('Are you sure you want to revoke this pending invitation?')) return;
    try {
      await zipbiApi.revokeInvitation(adminId);
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to revoke invitation');
    }
  };

  // Deactivate Admin Account
  const handleDeactivate = async (adminId: string) => {
    if (!confirm('Are you sure you want to deactivate this admin account? The user will not be able to log in.')) return;
    try {
      await zipbiApi.deactivateAdmin(adminId);
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to deactivate account');
    }
  };

  // Reactivate Admin Account
  const handleReactivate = async (adminId: string) => {
    try {
      await zipbiApi.reactivateAdmin(adminId);
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to reactivate account');
    }
  };

  // Open Admin Profile Modal
  const handleViewProfile = async (admin: Admin) => {
    setSelectedAdmin(admin);
    setIsProfileLoading(true);
    try {
      const allBiz = await zipbiApi.getBusinesses({ adminId: admin.id, pageSize: 50 });
      setAdminContributions(allBiz.data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsProfileLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Admin Team</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage administrative staff, ambassadors, and contributor performance rankings.
          </p>
        </div>

        <Button
          onClick={() => setIsInviteModalOpen(true)}
          icon={<UserPlus className="w-4 h-4" />}
          className="bg-teal-700 hover:bg-teal-800"
        >
          Add / Invite Admin
        </Button>
      </div>

      {/* Tabs: Admins vs Leaderboard */}
      <div className="flex items-center gap-2 border-b border-slate-200/90 pb-px">
        <button
          onClick={() => setActiveTab('admins')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'admins'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Admin Team ({admins.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'leaderboard'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>Leaderboard</span>
        </button>
      </div>

      {/* TAB 1: ADMINS LIST */}
      {activeTab === 'admins' && (
        <div className="space-y-4">
          {/* Role & Status Summary Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-2">
              <span className="text-slate-500 font-medium">Active Normal Admins:</span>
              <span className="font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-lg border border-teal-200">
                {admins.filter((a) => a.role === 'ADMIN' && a.status === 'active').length}
              </span>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-2">
              <span className="text-slate-500 font-medium">Active Super Admins:</span>
              <span className="font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200">
                {admins.filter((a) => a.role === 'SUPER_ADMIN' && a.status === 'active').length}
              </span>
            </div>
            {admins.some((a) => a.status === 'pending') && (
              <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-2">
                <span className="text-slate-500 font-medium">Pending Invitations:</span>
                <span className="font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                  {admins.filter((a) => a.status === 'pending').length}
                </span>
              </div>
            )}
            {admins.some((a) => a.status === 'deactivated' || a.status === 'inactive' || a.status === 'suspended') && (
              <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-2">
                <span className="text-slate-500 font-medium">Deactivated:</span>
                <span className="font-bold text-rose-800 bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-200">
                  {admins.filter((a) => a.status === 'deactivated' || a.status === 'inactive' || a.status === 'suspended').length}
                </span>
              </div>
            )}
          </div>

          <Card className="p-0 overflow-hidden">
          {isLoading ? (
            <TableSkeleton rows={6} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-6">Admin</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Joined Date</th>
                    <th className="py-3.5 px-4 text-center">Submissions</th>
                    <th className="py-3.5 px-4 text-center">Approved</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {admins.map((admin) => (
                    <tr key={admin.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Name & Email */}
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-700 font-bold flex items-center justify-center border border-teal-200">
                            {admin.full_name[0]}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{admin.full_name}</div>
                            <div className="text-[11px] text-slate-400">{admin.email}</div>
                          </div>
                        </div>
                      </td>

                      {/* Role */}
                      <td className="py-3.5 px-4">
                        <Badge variant={admin.role} size="sm" />
                      </td>

                      {/* Joined Date */}
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatDate(admin.created_at)}
                      </td>

                      {/* Submissions count */}
                      <td className="py-3.5 px-4 text-center font-bold text-slate-700">
                        {admin.total_submissions || 0}
                      </td>

                      {/* Approved count */}
                      <td className="py-3.5 px-4 text-center font-bold text-emerald-700">
                        {admin.approved_count || 0}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <Badge variant={admin.status} size="sm">
                          {admin.status === 'pending' ? 'Pending Invite' : admin.status === 'deactivated' ? 'Deactivated' : admin.status}
                        </Badge>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleViewProfile(admin)}
                            icon={<Eye className="w-3.5 h-3.5" />}
                          >
                            Profile
                          </Button>

                          {admin.role !== 'SUPER_ADMIN' && (
                            admin.status === 'pending' ? (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleResendInvite(admin.email)}
                                  className="text-[11px] font-bold text-teal-600 hover:text-teal-700 bg-teal-50 px-2 py-1 rounded-lg border border-teal-200"
                                  title="Resend invitation email"
                                >
                                  Resend
                                </button>
                                <button
                                  onClick={() => handleRevokeInvite(admin.id)}
                                  className="text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200"
                                  title="Revoke invitation"
                                >
                                  Revoke
                                </button>
                              </div>
                            ) : admin.status === 'active' ? (
                              <button
                                onClick={() => handleDeactivate(admin.id)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors"
                                title="Deactivate account"
                              >
                                <UserX className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleReactivate(admin.id)}
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                                title="Reactivate account"
                              >
                                <UserCheck className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
      )}

      {/* TAB 2: LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-4 animate-fade-in max-w-4xl">
          {/* Period Filter Pill Selector */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Top Normal Admin Contributors
            </span>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              {(['week', 'month', 'all'] as const).map((p) => {
                const labels = { week: 'This Week', month: 'This Month', all: 'All Time' };
                const isSelected = leaderboardPeriod === p;
                return (
                  <button
                    key={p}
                    onClick={() => setLeaderboardPeriod(p)}
                    className={`text-xs px-3 py-1 rounded-lg font-semibold transition-all ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {labels[p]}
                  </button>
                );
              })}
            </div>
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-6">Rank</th>
                    <th className="py-3.5 px-4">Admin</th>
                    <th className="py-3.5 px-4 text-right">Published Listings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboard.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-12 px-6 text-center">
                        <div className="text-xs font-bold text-slate-800">No Contributions Yet</div>
                        <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                          Leaderboard rankings will appear once admins start getting businesses published on ZipBi.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    leaderboard.map((c) => {
                    const rankStyles = {
                      1: 'bg-amber-100 text-amber-800 border-amber-300 font-bold',
                      2: 'bg-slate-200 text-slate-700 border-slate-300 font-bold',
                      3: 'bg-orange-100 text-orange-800 border-orange-300 font-bold',
                    };

                    return (
                      <tr key={c.admin_id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-4 px-6">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs border ${rankStyles[c.rank as 1 | 2 | 3] || 'bg-slate-100 text-slate-600'}`}>
                            {c.rank}
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-700 font-bold flex items-center justify-center border border-teal-200">
                              {c.admin_name[0]}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{c.admin_name}</div>
                              <div className="text-[11px] text-slate-400">{c.email}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right">
                          <span className="text-sm font-bold text-slate-900">{c.approved_count}</span>
                          <span className="text-xs text-slate-400 ml-1">approved</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Invite Admin Modal */}
      <Modal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        title="Add / Invite Admin"
        subtitle="Create a platform administrator or ambassador account."
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsInviteModalOpen(false)}
              disabled={isInviting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleInviteAdmin}
              isLoading={isInviting}
            >
              Send Invitation
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={inviteForm.full_name}
              onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })}
              placeholder="e.g. Ramesh Kannan"
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              placeholder="e.g. ramesh@zipbi.in"
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Role
            </label>
            <div className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-700 font-semibold flex items-center justify-between">
              <span>Normal Admin (Volunteer / Ambassador)</span>
              <span className="text-[10px] bg-teal-100 text-teal-800 px-2 py-0.5 rounded-md font-bold">Auto-Assigned</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Normal Admins can discover, draft, submit cafés, and track approval status.
            </p>
          </div>

          {inviteError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-2.5">
              <div className="flex items-start gap-2 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{inviteError.split('\n\n')[0]}</span>
              </div>
              {inviteError.includes('\n\n') && (
                <div className="text-[11px] bg-white/80 border border-rose-100 rounded-lg p-2.5 font-mono whitespace-pre-wrap leading-relaxed text-slate-700">
                  {inviteError.split('\n\n').slice(1).join('\n\n')}
                </div>
              )}
              <div className="text-[10px] text-slate-500 pt-1.5 border-t border-rose-200/50 flex items-center justify-between">
                <span>Unconfirmed test accounts are auto-cleaned to prevent duplicates.</span>
                <a
                  href="https://supabase.com/dashboard/project/qjrdbcvkmqhjuqmczgrn/logs/auth-logs"
                  target="_blank"
                  rel="noreferrer"
                  className="text-teal-700 underline font-semibold hover:text-teal-800"
                >
                  View Supabase Auth Logs →
                </a>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-400">
            Invitations are delivered instantly via Gmail SMTP and Supabase Auth with a secure 24-hour activation link.
          </p>
        </div>
      </Modal>

      {/* Individual Admin Profile Modal */}
      {selectedAdmin && (
        <Modal
          isOpen={Boolean(selectedAdmin)}
          onClose={() => setSelectedAdmin(null)}
          title={`Admin Profile: ${selectedAdmin.full_name}`}
          maxWidth="2xl"
          footer={
            <Button variant="secondary" size="sm" onClick={() => setSelectedAdmin(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-6">
            {/* Header info */}
            <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
              <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-800 font-bold text-lg flex items-center justify-center border border-teal-200">
                {selectedAdmin.full_name[0]}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-bold text-slate-900">{selectedAdmin.full_name}</h4>
                  <Badge variant={selectedAdmin.role} size="sm" />
                  <Badge variant={selectedAdmin.status} size="sm" />
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{selectedAdmin.email}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Member since {formatDate(selectedAdmin.created_at)}
                </div>
              </div>
            </div>

            {/* 4 Contribution KPI tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-center">
                <div className="text-xl font-bold text-slate-900">{selectedAdmin.total_submissions || 0}</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">Total Submissions</div>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-center">
                <div className="text-xl font-bold text-emerald-700">{selectedAdmin.approved_count || 0}</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">Approved & Live</div>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-center">
                <div className="text-xl font-bold text-amber-700">{selectedAdmin.pending_count || 0}</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">In Review Queue</div>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-center">
                <div className="text-xl font-bold text-slate-600">{selectedAdmin.draft_count || 0}</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">Drafts</div>
              </div>
            </div>

            {/* Contributions Table */}
            <div>
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
                Business Contributions History ({adminContributions.length})
              </h5>

              {isProfileLoading ? (
                <div className="p-6 text-center text-xs text-slate-400">Loading contributions...</div>
              ) : adminContributions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-100">
                  No businesses contributed by this admin yet.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Business</th>
                        <th className="py-2.5 px-3">Locality</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {adminContributions.map(b => (
                        <tr key={b.id}>
                          <td className="py-2 px-3 font-semibold text-slate-900">{b.name}</td>
                          <td className="py-2 px-3 text-slate-600">{b.locality}</td>
                          <td className="py-2 px-3"><Badge variant={b.status} size="sm" /></td>
                          <td className="py-2 px-3 text-right text-slate-400">{formatDate(b.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
