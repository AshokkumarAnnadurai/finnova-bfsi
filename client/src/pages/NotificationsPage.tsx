import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Clock, ExternalLink } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { LoadingState } from '../components/ui/States';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { AuditLog, NotificationItem } from '../types';

const PAGE_SIZE = 10;

export function NotificationsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activities, setActivities] = useState<AuditLog[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [category, setCategory] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (unreadOnly) params.set('unreadOnly', 'true');
      const res = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
        recentActivities: AuditLog[];
      }>(`/api/notifications?${params.toString()}`);
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      setActivities(res.recentActivities);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
    loadData();
  }, [category, unreadOnly]);

  const toggleRead = async (n: NotificationItem) => {
    await apiRequest(`/api/notifications/${n.id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ read: !n.read }),
    });
    await loadData();
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
    toast('All Caught Up', 'Marked all notifications as read.', 'success');
    await loadData();
  };

  const paginated = notifications.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Activity Center"
        description="Operational alerts across loans, KYC, insurance renewals, compliance, and payments."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Notifications' }]}
        actions={
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read ({unreadCount})
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Notifications Feed */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {['', 'Loan', 'KYC', 'Insurance', 'Compliance', 'Payment', 'Customer'].map((cat) => (
                <button
                  key={cat || 'all'}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    category === cat ? 'bg-[#10243A] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {cat || 'All'}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="rounded text-[#13B8A6]"
              />
              Unread only
            </label>
          </div>

          {loading ? (
            <LoadingState label="Loading notifications..." />
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
              <div className="divide-y divide-slate-100">
                {paginated.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-3 transition-colors ${
                      n.read ? 'bg-white' : 'bg-teal-50/35'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${
                          n.read ? 'bg-slate-300' : 'bg-[#13B8A6]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#10243A]">{n.title}</p>
                          <Badge
                            label={n.category}
                            tone={n.severity === 'critical' ? 'danger' : n.severity === 'warning' ? 'warning' : n.severity === 'success' ? 'success' : 'info'}
                          />
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                        <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleRead(n)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        {n.read ? 'Mark Unread' : 'Mark Read'}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(n.link || '/')}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-[#0F9D8D]"
                        title="Open Module"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {paginated.length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center">
                    <Bell className="h-6 w-6 text-slate-300 mb-2" />
                    No notifications match this filter.
                  </div>
                )}
              </div>
              <Pagination page={page} totalItems={notifications.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </div>
          )}
        </div>

        {/* Recent Activity Timeline */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs h-fit">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="h-4 w-4 text-[#13B8A6]" />
            <h3 className="text-sm font-bold text-[#10243A]">Recent Activity Timeline</h3>
          </div>
          <div className="space-y-3.5 max-h-[560px] overflow-y-auto pr-1">
            {activities.map((a) => (
              <div key={a.id} className="border-l-2 border-[#13B8A6]/40 pl-3 py-0.5 text-xs">
                <p className="font-semibold text-[#10243A]">{a.action}</p>
                <p className="text-slate-600 mt-0.5">{a.details}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {a.actorName} &bull; {formatDateTime(a.timestamp)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
