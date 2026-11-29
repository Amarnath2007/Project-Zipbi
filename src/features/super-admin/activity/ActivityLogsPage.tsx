import React, { useState, useEffect } from 'react';
import { 
  History, 
  Filter, 
  Search, 
  User, 
  Store, 
  Calendar, 
  CheckCircle, 
  FileText, 
  Edit3, 
  RotateCcw, 
  Archive,
  Eye,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { ActivityLog, Admin, Business } from '@/types';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Modal } from '@/components/shared/Modal';
import { TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/formatters';

export const ActivityLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [adminsList, setAdminsList] = useState<Admin[]>([]);
  const [selectedAdminId, setSelectedAdminId] = useState<string>('');
  const [selectedActionType, setSelectedActionType] = useState<string>('');
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchLogs = async () => {
    try {
      setIsLoading(true);
      const data = await zipbiApi.getRecentActivities(100, {
        adminId: selectedAdminId || undefined,
        actionType: selectedActionType || undefined,
      });
      setLogs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    zipbiApi.getAdmins().then(setAdminsList);
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [selectedAdminId, selectedActionType]);

  const actionTypes = [
    { value: 'BUSINESS_APPROVED', label: 'Business Approved' },
    { value: 'BUSINESS_SUBMITTED', label: 'Business Submitted' },
    { value: 'CHANGES_REQUESTED', label: 'Changes Requested' },
    { value: 'BUSINESS_CREATED', label: 'Draft Created' },
    { value: 'BUSINESS_EDITED', label: 'Business Edited' },
    { value: 'BUSINESS_ARCHIVED', label: 'Business Archived' },
    { value: 'BUSINESS_RESTORED', label: 'Business Restored' },
    { value: 'BUSINESS_DELETED', label: 'Business Permanently Deleted' },
    { value: 'ADMIN_INVITED', label: 'Admin Invited' },
    { value: 'ADMIN_STATUS_CHANGED', label: 'Admin Status Changed' },
  ];

  const getActionBadge = (type: string) => {
    const map: Record<string, { bg: string; text: string; icon: any }> = {
      BUSINESS_APPROVED: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', icon: CheckCircle },
      BUSINESS_SUBMITTED: { bg: 'bg-purple-50 border-purple-200', text: 'text-purple-700', icon: FileText },
      CHANGES_REQUESTED: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-700', icon: RotateCcw },
      BUSINESS_CREATED: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', icon: Edit3 },
      BUSINESS_ARCHIVED: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-700', icon: Archive },
      BUSINESS_RESTORED: { bg: 'bg-teal-50 border-teal-200', text: 'text-teal-700', icon: CheckCircle },
      BUSINESS_DELETED: { bg: 'bg-red-50 border-red-200', text: 'text-red-700', icon: Trash2 },
    };

    const style = map[type] || { bg: 'bg-slate-50 border-slate-200', text: 'text-slate-700', icon: History };
    const Icon = style.icon;

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${style.bg} ${style.text}`}>
        <Icon className="w-3 h-3" />
        <span>{type.replace(/_/g, ' ')}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Activity Logs</h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Immutable system audit history generated at the database level for all administrative operations.
        </p>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="w-full sm:w-64">
          <select
            value={selectedAdminId}
            onChange={(e) => setSelectedAdminId(e.target.value)}
            className="w-full text-xs bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:border-teal-500 font-medium"
          >
            <option value="">All Performing Admins</option>
            {adminsList.map((a) => (
              <option key={a.id} value={a.id}>{a.full_name} ({a.role})</option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-64">
          <select
            value={selectedActionType}
            onChange={(e) => setSelectedActionType(e.target.value)}
            className="w-full text-xs bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:border-teal-500 font-medium"
          >
            <option value="">All Action Types</option>
            {actionTypes.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        {(selectedAdminId || selectedActionType) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedAdminId('');
              setSelectedActionType('');
            }}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            Clear Filters
          </Button>
        )}
      </div>

      {/* Logs Table */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={8} />
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            No audit logs found matching the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-6">Action</th>
                  <th className="py-3.5 px-4">Description</th>
                  <th className="py-3.5 px-4">Performed By</th>
                  <th className="py-3.5 px-4">Target Business</th>
                  <th className="py-3.5 px-4">Timestamp</th>
                  <th className="py-3.5 px-6 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr 
                    key={log.id} 
                    className="hover:bg-slate-50/60 transition-colors cursor-pointer"
                    onClick={() => setSelectedLog(log)}
                  >
                    {/* Action Type Badge */}
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      {getActionBadge(log.action_type)}
                    </td>

                    {/* Description */}
                    <td className="py-3.5 px-4 font-semibold text-slate-800 max-w-sm truncate">
                      {log.description}
                    </td>

                    {/* Performed By */}
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>{log.performed_by_name || 'System Admin'}</span>
                      </div>
                    </td>

                    {/* Target Business */}
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {log.business_name ? (
                        <div className="flex items-center gap-1.5">
                          <Store className="w-3.5 h-3.5 text-slate-400" />
                          <span>{log.business_name}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">—</span>
                      )}
                    </td>

                    {/* Timestamp */}
                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                      <div>{formatDateTime(log.created_at)}</div>
                      <div className="text-[10px] text-slate-400">{formatRelativeTime(log.created_at)}</div>
                    </td>

                    {/* Detail trigger */}
                    <td className="py-3.5 px-6 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLog(log);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Log Detail Modal */}
      {selectedLog && (
        <Modal
          isOpen={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          title="Activity Log Event Details"
          subtitle={`Event ID: ${selectedLog.id}`}
          footer={
            <Button variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-semibold">Action Type:</span>
                <div>{getActionBadge(selectedLog.action_type)}</div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-semibold">Description:</span>
                <span className="font-bold text-slate-900">{selectedLog.description}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-semibold">Performed By:</span>
                <span className="text-slate-800">{selectedLog.performed_by_name || 'System Admin'} ({selectedLog.performed_by_role || 'ADMIN'})</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-semibold">Target Business:</span>
                <span className="text-slate-800">{selectedLog.business_name || 'None'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-semibold">Timestamp:</span>
                <span className="font-mono text-slate-700">{formatDateTime(selectedLog.created_at)}</span>
              </div>
            </div>

            <div>
              <span className="font-bold text-slate-800 uppercase tracking-wide block mb-1">
                JSON Metadata Payload
              </span>
              <pre className="p-3 bg-slate-900 text-teal-300 rounded-xl font-mono text-[11px] overflow-x-auto">
                {JSON.stringify(selectedLog.metadata || {}, null, 2)}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
