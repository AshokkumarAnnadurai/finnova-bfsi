import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  Building2,
  Calendar,
  CreditCard,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import { NotificationItem } from '../../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, permission: 'dashboard:view' },
  { label: 'Customers', to: '/customers', icon: Users, permission: 'customers:read' },
  { label: 'Accounts', to: '/accounts', icon: Wallet, permission: 'accounts:read' },
  { label: 'Transactions', to: '/transactions', icon: ArrowLeftRight, permission: 'transactions:read' },
  { label: 'Loan Management', to: '/loans', icon: Landmark, permission: 'loans:read' },
  { label: 'Insurance', to: '/insurance', icon: ShieldCheck, permission: 'insurance:read' },
  { label: 'Payments', to: '/payments', icon: CreditCard, permission: 'payments:read' },
  { label: 'Risk & Compliance', to: '/compliance', icon: ShieldAlert, permission: 'compliance:read' },
  { label: 'Reports & Analytics', to: '/reports', icon: BarChart3, permission: 'reports:view' },
  { label: 'AI Financial Assistant', to: '/ai-assistant', icon: Bot, permission: 'ai:use' },
  { label: 'Settings', to: '/settings', icon: Settings, permission: 'dashboard:view' },
];

export function AppShell() {
  const { user, hasPermission, logout, dateRange, setDateRange } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    { type: string; id: string; title: string; subtitle: string; link: string }[]
  >([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const loadNotifications = async () => {
    try {
      const data = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/notifications?unreadOnly=false'
      );
      setNotifications(data.notifications.slice(0, 6));
      setUnreadCount(data.unreadCount);
    } catch {
      // ignore background poll failures
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{
          results: { type: string; id: string; title: string; subtitle: string; link: string }[];
        }>(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`);
        setSearchResults(res.results);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleLogout = async () => {
    await logout();
    toast('Signed out', 'You have securely ended your FinNova session.', 'info');
    navigate('/login');
  };

  const visibleNav = NAV_ITEMS.filter((item) => hasPermission(item.permission));

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#10243A]/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 w-64 bg-[#10243A] text-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-[#13B8A6] flex items-center justify-center shadow-sm">
              <Building2 className="h-5 w-5 text-[#10243A]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-bold text-white tracking-tight">FinNova</span>
                <span className="rounded bg-[#13B8A6]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#13B8A6]">
                  DEMO
                </span>
              </div>
              <p className="text-[10px] text-slate-400">Enterprise BFSI Suite</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#13B8A6] text-[#10243A] font-semibold shadow-xs'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-xl bg-white/6 p-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#13B8A6]" />
              <span className="text-xs font-semibold text-white truncate">{user?.role}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400 truncate">{user?.branch}</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Search */}
            <div ref={searchRef} className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                placeholder="Global search: customers, accounts, loans, policies..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-[#10243A] placeholder:text-slate-400 focus:bg-white focus:border-[#13B8A6] focus:outline-none"
              />
              {searchOpen && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden z-50 max-h-80 overflow-y-auto">
                  {searchResults.map((r) => (
                    <button
                      key={`${r.type}-${r.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate(r.link);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-b-0 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#10243A] truncate">{r.title}</p>
                        <p className="text-xs text-slate-500 truncate">{r.subtitle}</p>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                        {r.type}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Date Selector */}
            <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                aria-label="Dashboard date range"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
                <option value="6m">Last 6 Months</option>
                <option value="12m">Last 12 Months</option>
                <option value="all">All Time</option>
              </select>
            </div>

            {/* Role Indicator */}
            <span className="hidden sm:inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0F9D8D]">
              {user?.role}
            </span>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                    <span className="text-xs font-bold text-[#10243A]">Notifications ({unreadCount} unread)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/notifications');
                      }}
                      className="text-xs font-semibold text-[#13B8A6] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          if (!n.read) {
                            await apiRequest(`/api/notifications/${n.id}/read`, {
                              method: 'PATCH',
                              body: JSON.stringify({ read: true }),
                            });
                            loadNotifications();
                          }
                          setNotifOpen(false);
                          navigate(n.link || '/notifications');
                        }}
                        className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 ${
                          !n.read ? 'bg-teal-50/30' : ''
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#10243A]">{n.title}</p>
                        <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{n.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Help Center */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="Help Center"
            >
              <HelpCircle className="h-5 w-5" />
            </button>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100 transition-colors"
              >
                <div className="h-8 w-8 rounded-full bg-[#10243A] text-white text-xs font-bold flex items-center justify-center">
                  {user?.avatarInitials || 'FN'}
                </div>
                <div className="hidden xl:block text-left">
                  <p className="text-xs font-semibold text-[#10243A] leading-none">{user?.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-none">{user?.email}</p>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white shadow-xl z-50 py-1.5">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-xs font-bold text-[#10243A]">{user?.name}</p>
                    <p className="text-[11px] text-slate-500">{user?.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/notifications');
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Bell className="h-3.5 w-3.5" /> Notification Center
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Settings className="h-3.5 w-3.5" /> Settings &amp; Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Help Center Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="FinNova Help Center & Demo Guide"
        subtitle="Stakeholder Demonstration Environment Overview"
      >
        <div className="space-y-4 text-sm text-slate-600">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <strong>Prototype Notice:</strong> FinNova is a stakeholder demonstration prototype. All customers,
            accounts, transactions, loan applications, policies, claims, and compliance alerts are simulated.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 p-3">
              <h4 className="font-semibold text-[#10243A] text-xs">1. Role-Based Access Control</h4>
              <p className="text-xs text-slate-500 mt-1">
                Sign out and switch roles on the login screen to test permissions across Super Admin, Loan Officer,
                Insurance Officer, Compliance Officer, RM, and Auditor views.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <h4 className="font-semibold text-[#10243A] text-xs">2. Interactive Simulations</h4>
              <p className="text-xs text-slate-500 mt-1">
                Simulate deposits, withdrawals, internal transfers, 8-step loan disbursements, 6-stage insurance
                claims, and compliance case resolutions with live KPI updates.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <h4 className="font-semibold text-[#10243A] text-xs">3. FinNova AI Assistant</h4>
              <p className="text-xs text-slate-500 mt-1">
                Queries are answered strictly from authorized server-side portfolio data. All decisions remain subject
                to human officer review.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <h4 className="font-semibold text-[#10243A] text-xs">4. Resetting Demo Data</h4>
              <p className="text-xs text-slate-500 mt-1">
                Administrators can restore the original seeded dataset anytime from Settings &rarr; System Configuration.
              </p>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
