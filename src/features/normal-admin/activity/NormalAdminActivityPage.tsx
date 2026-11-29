import React, { useState, useEffect } from 'react';
import { 
  Send, 
  CheckCircle, 
  Edit3, 
  RotateCcw, 
  Activity, 
  Clock, 
  FileText,
  Calendar
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { zipbiApi } from '@/lib/supabase/client';
import { queryCache } from '@/lib/cache/queryCache';
import { ActivityLog } from '@/types';
import { Card } from '@/components/shared/Card';
import { Skeleton } from '@/components/shared/LoadingSkeleton';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/formatters';

export const NormalAdminActivityPage: React.FC = () => {
  const { user } = useAuth();
  const [activities, setActivities] = useState<ActivityLog[]>(() => 
    queryCache.getImmediate<ActivityLog[]>(`recent_activities_20_{"adminId":"${user?.id}"}`) || []
  );
  const [isLoading, setIsLoading] = useState(activities.length === 0);

  useEffect(() => {
    if (!user) return;

    const fetchActivity = async () => {
      try {
        setIsLoading(true);
        const data = await zipbiApi.getRecentActivities(30, { adminId: user.id });
        setActivities(data);
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };

    fetchActivity();
  }, [user?.id]);

  // Group activities by relative day: Today, Yesterday, or specific date
  const groupedActivities = React.useMemo(() => {
    const groups: Record<string, ActivityLog[]> = {};

    activities.forEach((act) => {
      const date = new Date(act.created_at);
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(today.getDate() - 1);

      let key = date.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
      if (date.toDateString() === today.toDateString()) {
        key = 'Today';
      } else if (date.toDateString() === yesterday.toDateString()) {
        key = 'Yesterday';
      }

      if (!groups[key]) groups[key] = [];
      groups[key].push(act);
    });

    return groups;
  }, [activities]);

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'BUSINESS_SUBMITTED':
        return (
          <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 border border-teal-200">
            <Send className="w-4 h-4" />
          </div>
        );
      case 'BUSINESS_PUBLISHED':
      case 'BUSINESS_APPROVED':
        return (
          <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200">
            <CheckCircle className="w-4 h-4" />
          </div>
        );
      case 'BUSINESS_CREATED':
        return (
          <div className="w-8 h-8 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-200">
            <Edit3 className="w-4 h-4" />
          </div>
        );
      case 'CHANGES_REQUESTED':
        return (
          <div className="w-8 h-8 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-200">
            <RotateCcw className="w-4 h-4" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
        );
    }
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          My Activity
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Your recent contributions on ZipBi.
        </p>
      </div>

      {isLoading && activities.length === 0 ? (
        <Card className="p-6 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-start gap-3">
              <Skeleton className="w-8 h-8 rounded-full shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="w-1/2 h-3.5" />
                <Skeleton className="w-1/4 h-2.5" />
              </div>
            </div>
          ))}
        </Card>
      ) : Object.keys(groupedActivities).length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <Clock className="w-10 h-10 mx-auto text-slate-300 stroke-1" />
          <h3 className="text-sm font-bold text-slate-800">No activity yet</h3>
          <p className="text-xs text-slate-400">
            Your submissions, edits, and publication updates will appear here.
          </p>
        </Card>
      ) : (
        /* Timeline matching Mockup 9 */
        <div className="space-y-6">
          {Object.entries(groupedActivities).map(([dayLabel, logs]) => (
            <div key={dayLabel} className="space-y-3">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block px-1">
                {dayLabel}
              </span>

              <Card className="p-2 sm:p-3 divide-y divide-slate-100">
                {logs.map((log) => {
                  const logTime = new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const bizName = log.metadata?.business_name || log.metadata?.business || 'Business Listing';

                  return (
                    <div key={log.id} className="py-3 px-2 flex items-start gap-3.5 hover:bg-slate-50/60 rounded-xl transition-colors">
                      {getActivityIcon(log.action_type)}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 leading-snug">
                          {log.description}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          {bizName && (
                            <>
                              <span className="font-semibold text-slate-600 truncate">{bizName}</span>
                              <span>•</span>
                            </>
                          )}
                          <span>{logTime}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </Card>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
