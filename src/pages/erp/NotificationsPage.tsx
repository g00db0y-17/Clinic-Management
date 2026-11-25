import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';

interface NotificationRow {
  id: number;
  branchId: number | null;
  channel: string;
  recipient: string | null;
  title: string;
  message: string;
  status: string;
  createdAt: string;
}

export default function NotificationsPage() {
  const { selectedBranchId, toast } = useApp();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const branchQuery = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', selectedBranchId],
    queryFn: () => apiRequest<{ notifications: NotificationRow[] }>(`/api/notifications${branchQuery}`),
  });

  const markReadMutation = useMutation({
    mutationFn: (id?: number) =>
      apiRequest('/api/notifications/mark-read', {
        method: 'POST',
        body: JSON.stringify(id ? { id } : {}),
      }),
    onSuccess: () => {
      toast('Notifications marked as read.', 'info');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const items = data?.notifications ?? [];
  const unreadCount = items.filter((n) => n.status !== 'READ').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('notifications')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Appointment confirmations, low-stock alerts, due reminders, and operational notifications.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markReadMutation.mutate(undefined)}
            disabled={markReadMutation.isPending}
            className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4 text-sky-600" />
            <span>Mark All Read ({unreadCount})</span>
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {isLoading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Bell className="w-6 h-6 text-slate-400" />
            <span>No notifications logged yet.</span>
          </div>
        ) : (
          items.map((n) => {
            const unread = n.status !== 'READ';
            return (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${
                  unread ? 'bg-sky-50/40 dark:bg-sky-950/20' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {n.channel}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                    {n.recipient && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {n.recipient}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">
                    {n.title}
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">{n.message}</div>
                </div>
                {unread && (
                  <button
                    type="button"
                    onClick={() => markReadMutation.mutate(n.id)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Read
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
