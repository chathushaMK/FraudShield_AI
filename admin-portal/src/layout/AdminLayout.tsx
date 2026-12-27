import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  Settings as SettingsIcon,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ADMIN_NAV_ITEMS, ADMIN_NAV_SECTIONS, findAdminNavItem } from './adminNavigation';
import NotificationPanel from '@shared/components/common/NotificationPanel';
import SearchInput from '@shared/components/common/SearchInput';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAuth } from '@shared/context/AuthContext';
import { useToast } from '@shared/context/ToastContext';
import { useClickOutside } from '@shared/hooks/useClickOutside';
import { api, USE_MOCK_API } from '@shared/services';
import type { AppNotification } from '@shared/types';
import { cn } from '@shared/utils/cn';

/**
 * Dedicated Administrator Layout (Admin Console).
 * Uses a dark charcoal-slate governance sidebar with indigo accents and
 * admin-scoped navigation, search, notifications and profile actions.
 */
export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { toast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mobileSearch, setMobileSearch] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(true);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const closeNotif = useCallback(() => setNotifOpen(false), []);
  const closeProfile = useCallback(() => setProfileOpen(false), []);
  useClickOutside(notifRef, closeNotif, notifOpen);
  useClickOutside(profileRef, closeProfile, profileOpen);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    api
      .getNotifications()
      .then((items) => active && setNotifications(items))
      .catch(() => active && setNotifications([]))
      .finally(() => active && setNotifLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const navItem = findAdminNavItem(location.pathname);
  const unread = notifications.filter((n) => !n.read).length;

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    toast({ title: 'Signed out', description: 'Admin session closed.', variant: 'info' });
    navigate('/login', { replace: true });
  };

  const handleSearch = (value: string) => {
    const term = value.trim();
    if (!term) return;
    navigate(`/admin/fraud-monitoring?q=${encodeURIComponent(term)}`);
    setMobileSearch(false);
  };

  const handleSelectNotification = (n: AppNotification) => {
    setNotifications((list) => list.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
    setNotifOpen(false);
    if (n.type === 'model') navigate('/admin/models');
    else if (n.type === 'system') navigate('/admin/reports');
    else if (n.transactionId) navigate(`/admin/fraud-monitoring?id=${encodeURIComponent(n.transactionId)}`);
    else navigate('/admin/audit-logs');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-slate-950/60 transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setMobileOpen(false)}
        aria-hidden
      />

      {/* Dedicated Admin Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-slate-950 text-slate-300 transition-transform duration-200 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Admin Console navigation"
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/10 px-5">
          <NavLink to="/admin/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
              <Shield className="h-[18px] w-[18px]" />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight text-white">FraudShield AI</span>
              <span className="block text-[10px] font-semibold uppercase tracking-widest text-indigo-400">Admin Console</span>
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close admin menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="scrollbar-dark flex-1 overflow-y-auto px-3 py-4">
          {ADMIN_NAV_SECTIONS.map((section) => (
            <div key={section} className="mb-5">
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{section}</p>
              <ul className="space-y-0.5">
                {ADMIN_NAV_ITEMS.filter((item) => item.section === section).map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          isActive ? 'bg-indigo-500/15 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-indigo-400" aria-hidden />}
                          <item.icon
                            className={cn(
                              'h-[18px] w-[18px] shrink-0',
                              isActive ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300',
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="mx-1 mt-2 rounded-lg border border-indigo-500/20 bg-indigo-950/40 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-200">
              <span className={cn('h-2 w-2 rounded-full', USE_MOCK_API ? 'bg-amber-400' : 'bg-emerald-400')} />
              {USE_MOCK_API ? 'Admin Portal (:5173)' : 'FastAPI RBAC Live'}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Elevated platform governance scope.
            </p>
            <a
              href={import.meta.env.VITE_ANALYST_PORTAL_URL || 'http://localhost:5174'}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300 hover:text-indigo-200"
            >
              Open Analyst Portal <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </nav>

        {/* Admin Footer */}
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/40">
              {user?.avatarInitials ?? 'AD'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user?.name ?? 'Admin'}</p>
              <p className="truncate text-xs text-indigo-300/80">{user?.title ?? 'Platform Administrator'}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-slate-900">{navItem?.label ?? 'Admin Console'}</h2>
                <span className="hidden rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700 ring-1 ring-inset ring-indigo-600/20 sm:inline-flex">
                  Admin
                </span>
              </div>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{navItem?.description}</p>
            </div>

            <SearchInput
              value={query}
              onChange={setQuery}
              onSubmit={handleSearch}
              placeholder="Search monitored transactionsâ€¦"
              ariaLabel="Admin fraud monitoring search"
              className="hidden w-64 md:block xl:w-72"
            />

            <button
              type="button"
              onClick={() => setMobileSearch((v) => !v)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Toggle search"
            >
              {mobileSearch ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className={cn('relative rounded-lg p-2 text-slate-600 hover:bg-slate-100', notifOpen && 'bg-slate-100')}
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
                aria-expanded={notifOpen}
              >
                <Bell className="h-5 w-5" />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
                    {unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 max-sm:fixed max-sm:inset-x-4 max-sm:top-16">
                  <NotificationPanel
                    notifications={notifications}
                    loading={notifLoading}
                    onSelect={handleSelectNotification}
                    onMarkAllRead={() => setNotifications((list) => list.map((n) => ({ ...n, read: true })))}
                    onClear={() => setNotifications([])}
                    className="max-sm:w-full max-sm:max-w-none"
                  />
                </div>
              )}
            </div>

            {/* Admin Profile Menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className={cn('flex items-center gap-2 rounded-lg p-1 pr-1.5 hover:bg-slate-100', profileOpen && 'bg-slate-100')}
                aria-label="Open admin profile menu"
                aria-expanded={profileOpen}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-700 text-xs font-semibold text-white">
                  {user?.avatarInitials ?? 'AD'}
                </span>
                <span className="hidden text-left leading-tight lg:block">
                  <span className="block text-sm font-medium text-slate-800">{user?.name ?? 'Admin'}</span>
                  <span className="block text-[11px] text-indigo-600">Administrator</span>
                </span>
                <ChevronDown className="hidden h-4 w-4 text-slate-400 lg:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-60 animate-pop-in overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="text-sm font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <div className="p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/admin/system-config');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <SlidersHorizontal className="h-4 w-4 text-slate-400" /> System Configuration
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/admin/settings');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <SettingsIcon className="h-4 w-4 text-slate-400" /> Admin Settings
                    </button>
                  </div>
                  <div className="border-t border-slate-100 p-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" /> Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {mobileSearch && (
            <div className="border-t border-slate-100 px-4 py-2.5 md:hidden">
              <SearchInput value={query} onChange={setQuery} onSubmit={handleSearch} placeholder="Search transaction IDâ€¦ (press Enter)" />
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>

        <footer className="border-t border-slate-200 px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1600px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>Â© {new Date().getFullYear()} FraudShield AI Â· Platform Administration Console</span>
            <span>Role: Administrator Â· {USE_MOCK_API ? 'Frontend demo auth & mock data' : 'FastAPI RBAC Connected'}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
