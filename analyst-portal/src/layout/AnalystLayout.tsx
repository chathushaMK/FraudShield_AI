import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  Radar,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { ANALYST_NAV_ITEMS, ANALYST_NAV_SECTIONS, findAnalystNavItem } from './analystNavigation';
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
 * Dedicated Fraud Analyst Layout (Analyst Workspace).
 * Operational dark-navy SOC sidebar with blue/cyan accents, quick alert/case
 * shortcuts, and analyst-scoped search and notification routing.
 */
export default function AnalystLayout() {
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

  const navItem = findAnalystNavItem(location.pathname);
  const unread = notifications.filter((n) => !n.read).length;

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    toast({ title: 'Signed out', description: 'Analyst session ended.', variant: 'info' });
    navigate('/login', { replace: true });
  };

  const handleSearch = (value: string) => {
    const term = value.trim();
    if (!term) return;
    navigate(`/analyst/transactions?q=${encodeURIComponent(term)}`);
    setMobileSearch(false);
  };

  const handleSelectNotification = (n: AppNotification) => {
    setNotifications((list) => list.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
    setNotifOpen(false);
    if (n.type === 'anomaly' && n.transactionId) navigate(`/analyst/anomaly-detection?id=${encodeURIComponent(n.transactionId)}`);
    else if (n.transactionId) navigate(`/analyst/transactions?id=${encodeURIComponent(n.transactionId)}`);
    else if (n.type === 'system') navigate('/analyst/reports');
    else navigate('/analyst/alerts');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-slate-900/50 transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setMobileOpen(false)}
        aria-hidden
      />

      {/* Dedicated Fraud Analyst Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-900 text-slate-300 transition-transform duration-200 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Fraud Analyst navigation"
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/10 px-5">
          <NavLink to="/analyst/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
              <ShieldCheck className="h-[18px] w-[18px]" />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight text-white">FraudShield AI</span>
              <span className="block text-[10px] font-semibold uppercase tracking-widest text-sky-400">Analyst Workspace</span>
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close analyst menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="scrollbar-dark flex-1 overflow-y-auto px-3 py-4">
          {ANALYST_NAV_SECTIONS.map((section) => (
            <div key={section} className="mb-5">
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{section}</p>
              <ul className="space-y-0.5">
                {ANALYST_NAV_ITEMS.filter((item) => item.section === section).map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-sky-400" aria-hidden />}
                          <span className="flex min-w-0 items-center gap-3">
                            <item.icon
                              className={cn(
                                'h-[18px] w-[18px] shrink-0',
                                isActive ? 'text-sky-300' : 'text-slate-500 group-hover:text-slate-300',
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.path === '/analyst/alerts' && unread > 0 && (
                            <span className="num rounded-full bg-red-500/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {unread}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="mx-1 mt-2 rounded-lg border border-sky-400/15 bg-sky-950/30 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-200">
              <Radar className="h-3.5 w-3.5 text-sky-400" />
              Analyst Portal (:5174)
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {USE_MOCK_API ? 'SOC triage & simulated scoring stream.' : 'Live FastAPI scoring stream.'}
            </p>
            <a
              href={import.meta.env.VITE_ADMIN_PORTAL_URL || 'http://localhost:5173'}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
            >
              Open Admin Console <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </nav>

        {/* Analyst Footer */}
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-semibold text-sky-200 ring-1 ring-sky-400/30">
              {user?.avatarInitials ?? 'FA'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user?.name ?? 'Fraud Analyst'}</p>
              <p className="truncate text-xs text-sky-300/80">{user?.title ?? 'Fraud Operations'}</p>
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
              aria-label="Open analyst menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-slate-900">{navItem?.label ?? 'Analyst Workspace'}</h2>
                <span className="hidden rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-600/20 sm:inline-flex">
                  Fraud Analyst
                </span>
              </div>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{navItem?.description}</p>
            </div>

            <SearchInput
              value={query}
              onChange={setQuery}
              onSubmit={handleSearch}
              placeholder="Search transaction ID or merchantâ€¦"
              ariaLabel="Analyst transaction search"
              className="hidden w-64 md:block xl:w-80"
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
                aria-label={`Alerts${unread ? `, ${unread} unread` : ''}`}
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

            {/* Analyst Profile Menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className={cn('flex items-center gap-2 rounded-lg p-1 pr-1.5 hover:bg-slate-100', profileOpen && 'bg-slate-100')}
                aria-label="Open analyst profile menu"
                aria-expanded={profileOpen}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                  {user?.avatarInitials ?? 'FA'}
                </span>
                <span className="hidden text-left leading-tight lg:block">
                  <span className="block text-sm font-medium text-slate-800">{user?.name ?? 'Fraud Analyst'}</span>
                  <span className="block text-[11px] text-brand-600">Fraud Analyst</span>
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
                        navigate('/analyst/cases');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Briefcase className="h-4 w-4 text-slate-400" /> Investigation Cases
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/analyst/profile');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <User className="h-4 w-4 text-slate-400" /> Profile Settings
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
            <span>Â© {new Date().getFullYear()} FraudShield AI Â· Fraud Analyst Operations Workspace</span>
            <span>Role: Fraud Analyst Â· {USE_MOCK_API ? 'Frontend demo auth & simulated ML scores' : 'FastAPI RBAC Connected'}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
