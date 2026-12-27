import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CheckCircle2,
  Filter,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import Drawer from '@shared/components/common/Drawer';
import Toggle from '@shared/components/common/Toggle';
import EmptyState from '@shared/components/common/EmptyState';
import KPICard from '@shared/components/dashboard/KPICard';
import { ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { useAuth } from '@shared/context/AuthContext';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { ManagedUser, UserAccountStatus, UserRole } from '@shared/types/rbac';
import { formatDate, formatNumber, formatRelative } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Enter a valid work email'),
  role: z.enum(['admin', 'analyst']),
  title: z.string().trim().min(2, 'Job title is required'),
  department: z.string().trim().min(2, 'Department is required'),
});

type CreateUserForm = z.infer<typeof createUserSchema>;

const ROLE_OPTIONS: { value: UserRole | 'all'; label: string }[] = [
  { value: 'all', label: 'All roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'analyst', label: 'Fraud Analyst' },
];

const ACCOUNT_STATUS_OPTIONS: { value: UserAccountStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'invited', label: 'Invited' },
  { value: 'suspended', label: 'Suspended' },
];

const STATUS_PILL: Record<UserAccountStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  invited: 'bg-brand-50 text-brand-700 ring-brand-600/20',
  suspended: 'bg-red-50 text-red-700 ring-red-600/20',
};

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const state = useAsync(() => api.getUsers(), []);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<UserAccountStatus | 'all'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const form = useForm<CreateUserForm>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      name: '',
      email: '',
      role: 'analyst',
      title: 'Fraud Investigator',
      department: 'Fraud Operations',
    },
  });

  const filteredUsers = useMemo(() => {
    const list = state.data ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (
        term &&
        !u.name.toLowerCase().includes(term) &&
        !u.email.toLowerCase().includes(term) &&
        !u.department.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [state.data, search, roleFilter, statusFilter]);

  const handleCreateUser = async (values: CreateUserForm) => {
    setCreating(true);
    try {
      const created = await api.createUser({ ...values, mfaEnabled });
      state.setData((prev) => (prev ? [created, ...prev] : [created]));
      toast({
        title: 'User provisioned',
        description: `${created.name} (${created.role}) added to the RBAC directory.`,
        variant: 'success',
      });
      form.reset();
      setMfaEnabled(true);
      setDrawerOpen(false);
    } catch (err) {
      toast({ title: 'Could not create user', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (target: ManagedUser) => {
    if (target.email === currentUser?.email) {
      toast({ title: 'Action blocked', description: 'You cannot suspend your own active admin session.', variant: 'warning' });
      return;
    }
    const nextStatus: UserAccountStatus = target.status === 'suspended' ? 'active' : 'suspended';
    setBusyId(target.id);
    try {
      const updated = await api.updateUser(target.id, { status: nextStatus });
      state.setData((prev) => (prev ? prev.map((u) => (u.id === updated.id ? updated : u)) : prev));
      toast({
        title: nextStatus === 'suspended' ? 'User suspended' : 'User reactivated',
        description: `${updated.email} is now ${nextStatus}.`,
        variant: nextStatus === 'suspended' ? 'warning' : 'success',
      });
    } catch (err) {
      toast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRole = async (target: ManagedUser) => {
    if (target.email === currentUser?.email) {
      toast({ title: 'Action blocked', description: 'You cannot demote your own active admin account.', variant: 'warning' });
      return;
    }
    const nextRole: UserRole = target.role === 'admin' ? 'analyst' : 'admin';
    setBusyId(target.id);
    try {
      const updated = await api.updateUser(target.id, { role: nextRole });
      state.setData((prev) => (prev ? prev.map((u) => (u.id === updated.id ? updated : u)) : prev));
      toast({
        title: 'Role updated',
        description: `${updated.name} now has ${nextRole === 'admin' ? 'Admin' : 'Fraud Analyst'} privileges.`,
        variant: 'info',
      });
    } catch (err) {
      toast({ title: 'Role update failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (target: ManagedUser) => {
    if (target.email === currentUser?.email) {
      toast({ title: 'Action blocked', description: 'You cannot delete your own active account.', variant: 'warning' });
      return;
    }
    setBusyId(target.id);
    try {
      await api.deleteUser(target.id);
      state.setData((prev) => (prev ? prev.filter((u) => u.id !== target.id) : prev));
      toast({ title: 'User removed', description: `${target.email} was removed from RBAC access.`, variant: 'warning' });
    } catch (err) {
      toast({ title: 'Delete failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const columns: Column<ManagedUser>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'User',
        render: (u) => (
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">{u.name}</span>
              {u.email === currentUser?.email && (
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">You</span>
              )}
            </div>
            <p className="text-xs text-slate-500">{u.email}</p>
          </div>
        ),
      },
      {
        key: 'role',
        header: 'RBAC Role',
        render: (u) => (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
              u.role === 'admin'
                ? 'bg-indigo-50 text-indigo-700 ring-indigo-600/20'
                : 'bg-brand-50 text-brand-700 ring-brand-600/20',
            )}
          >
            {u.role === 'admin' ? 'Admin' : 'Fraud Analyst'}
          </span>
        ),
      },
      {
        key: 'department',
        header: 'Title & Department',
        hideBelow: 'md',
        render: (u) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{u.title}</p>
            <p className="text-slate-500">{u.department}</p>
          </div>
        ),
      },
      {
        key: 'mfa',
        header: 'MFA',
        hideBelow: 'lg',
        render: (u) =>
          u.mfaEnabled ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" /> Enabled
            </span>
          ) : (
            <span className="text-xs text-amber-700">Not enrolled</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (u) => (
          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset', STATUS_PILL[u.status])}>
            {u.status}
          </span>
        ),
      },
      {
        key: 'lastActive',
        header: 'Last Active',
        hideBelow: 'xl',
        render: (u) => (
          <div className="text-xs text-slate-500">
            <p>{formatRelative(u.lastActive)}</p>
            <p className="text-[11px] text-slate-400">Added {formatDate(u.createdAt)}</p>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (u) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={busyId === u.id || u.email === currentUser?.email}
              onClick={() => handleToggleRole(u)}
            >
              Switch Role
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busyId === u.id || u.email === currentUser?.email}
              leftIcon={u.status === 'suspended' ? <UserCheck className="h-3.5 w-3.5 text-emerald-600" /> : <UserX className="h-3.5 w-3.5 text-amber-600" />}
              onClick={() => handleToggleStatus(u)}
            >
              {u.status === 'suspended' ? 'Activate' : 'Suspend'}
            </Button>
            <button
              type="button"
              disabled={busyId === u.id || u.email === currentUser?.email}
              onClick={() => handleDelete(u)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-30"
              aria-label={`Delete ${u.name}`}
              title="Remove user"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId, currentUser?.email],
  );

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="User Management" description="Manage RBAC roles, MFA enrollment, and account lifecycle." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="User Management" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load users.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const all = state.data;
  const activeCount = all.filter((u) => u.status === 'active').length;
  const adminCount = all.filter((u) => u.role === 'admin').length;
  const analystCount = all.filter((u) => u.role === 'analyst').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description="Provision accounts, assign Admin or Fraud Analyst roles, and enforce access governance."
        actions={
          <Button leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setDrawerOpen(true)}>
            Add User
          </Button>
        }
      />

      {/* User KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard title="Total Directory Users" value={formatNumber(all.length)} icon={<Users className="h-5 w-5" />} iconBgClassName="bg-slate-100 text-slate-700" />
        <KPICard title="Active Accounts" value={formatNumber(activeCount)} icon={<CheckCircle2 className="h-5 w-5" />} iconBgClassName="bg-emerald-50 text-emerald-600" />
        <KPICard title="Administrators" value={formatNumber(adminCount)} icon={<Shield className="h-5 w-5" />} iconBgClassName="bg-indigo-50 text-indigo-600" />
        <KPICard title="Fraud Analysts" value={formatNumber(analystCount)} icon={<ShieldCheck className="h-5 w-5" />} iconBgClassName="bg-brand-50 text-brand-600" />
      </section>

      {/* Users Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by name, email or departmentâ€¦"
            className="w-full md:max-w-xs"
          />
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Role"
              value={roleFilter}
              defaultValue="all"
              options={ROLE_OPTIONS}
              icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
              onChange={setRoleFilter}
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              defaultValue="all"
              options={ACCOUNT_STATUS_OPTIONS}
              onChange={setStatusFilter}
            />
            {(search || roleFilter !== 'all' || statusFilter !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setRoleFilter('all');
                  setStatusFilter('all');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredUsers}
          rowKey={(u) => u.id}
          caption="RBAC user directory"
          emptyState={<EmptyState title="No users found" description="No accounts match the active search or role filters." />}
        />
      </Card>

      {/* Create User Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Provision New User"
        subtitle="Add an Administrator or Fraud Analyst account to the RBAC directory"
      >
        <form onSubmit={form.handleSubmit(handleCreateUser)} noValidate className="space-y-4 p-5">
          <div>
            <label htmlFor="new-user-name" className="label">
              Full Name
            </label>
            <input id="new-user-name" type="text" {...form.register('name')} className={cn('input', form.formState.errors.name && 'input-error')} />
            {form.formState.errors.name && <p className="field-error">{form.formState.errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="new-user-email" className="label">
              Work Email
            </label>
            <input
              id="new-user-email"
              type="email"
              placeholder="name@fraudshield.ai"
              {...form.register('email')}
              className={cn('input', form.formState.errors.email && 'input-error')}
            />
            {form.formState.errors.email && <p className="field-error">{form.formState.errors.email.message}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="new-user-role" className="label">
                Assigned RBAC Role
              </label>
              <select id="new-user-role" {...form.register('role')} className="input">
                <option value="analyst">Fraud Analyst</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-user-dept" className="label">
                Department
              </label>
              <input
                id="new-user-dept"
                type="text"
                {...form.register('department')}
                className={cn('input', form.formState.errors.department && 'input-error')}
              />
              {form.formState.errors.department && <p className="field-error">{form.formState.errors.department.message}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="new-user-title" className="label">
              Job Title
            </label>
            <input
              id="new-user-title"
              type="text"
              {...form.register('title')}
              className={cn('input', form.formState.errors.title && 'input-error')}
            />
            {form.formState.errors.title && <p className="field-error">{form.formState.errors.title.message}</p>}
          </div>

          <div className="border-t border-slate-100 pt-2">
            <Toggle
              label="Require Multi-Factor Authentication (MFA)"
              description="Prompt user to enroll TOTP / security key on first sign-in."
              checked={mfaEnabled}
              onChange={setMfaEnabled}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating} leftIcon={<UserPlus className="h-4 w-4" />}>
              Create User
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
