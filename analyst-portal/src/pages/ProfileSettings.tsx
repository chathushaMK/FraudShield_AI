import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Bell, Lock, Save, Sliders, User } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import Toggle from '@shared/components/common/Toggle';
import { InfoNote } from '@shared/components/common/Feedback';
import { useAuth } from '@shared/context/AuthContext';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import type { NotificationSettings, TableDensity } from '@shared/types/settings';
import { cn } from '@shared/utils/cn';

const analystProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  title: z.string().trim().min(2, 'Title is required'),
  phone: z.string().trim().min(6, 'Enter a valid phone number'),
  timezone: z.string().min(2),
});

type AnalystProfileForm = z.infer<typeof analystProfileSchema>;

const TIMEZONES = ['UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Asia/Singapore', 'Asia/Colombo'];

export default function ProfileSettings() {
  const { user, updateCurrentUser } = useAuth();
  const { settings, updateSection } = useSettings();
  const { toast } = useToast();

  const [tab, setTab] = useState<'profile' | 'alerts' | 'workspace'>('profile');
  const [notif, setNotif] = useState<NotificationSettings>(settings.notifications);
  const [pageSize, setPageSize] = useState(settings.preferences.pageSize);
  const [density, setDensity] = useState<TableDensity>(settings.preferences.density);

  const form = useForm<AnalystProfileForm>({
    resolver: zodResolver(analystProfileSchema),
    defaultValues: {
      name: user?.name ?? 'Marcus Chen',
      title: user?.title ?? 'Senior Fraud Analyst',
      phone: settings.profile.phone,
      timezone: settings.profile.timezone,
    },
  });

  const handleSaveProfile = (values: AnalystProfileForm) => {
    updateCurrentUser({ name: values.name, title: values.title });
    updateSection('profile', {
      ...settings.profile,
      fullName: values.name,
      role: values.title,
      phone: values.phone,
      timezone: values.timezone,
    });
    toast({ title: 'Profile updated', description: 'Your Fraud Analyst profile changes are saved.', variant: 'success' });
  };

  const handleSaveAlerts = () => {
    updateSection('notifications', notif);
    toast({ title: 'Alert preferences saved', description: 'Personal notification channels updated.', variant: 'success' });
  };

  const handleSaveWorkspace = () => {
    updateSection('preferences', { ...settings.preferences, pageSize, density });
    toast({ title: 'Workspace preferences saved', description: 'Table display density and page size updated.', variant: 'success' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile Settings"
        description="Manage your Fraud Analyst account details, personal triage notifications, and workspace display options."
      />

      <InfoNote>
        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
          <Lock className="h-3.5 w-3.5 text-slate-500" /> Role Scope: Fraud Analyst.
        </span>{' '}
        Global risk thresholds, ML model deployment, and RBAC user permissions are managed in the Admin Console.
      </InfoNote>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <nav className="lg:col-span-3">
          <Card className="p-2">
            <ul className="space-y-1">
              {(
                [
                  { id: 'profile', label: 'Personal Profile', icon: User, desc: 'Identity and timezone' },
                  { id: 'alerts', label: 'Alert Subscriptions', icon: Bell, desc: 'Triage notifications' },
                  { id: 'workspace', label: 'Workspace Display', icon: Sliders, desc: 'Rows and density' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                        tab === item.id ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <span className="block text-sm font-medium">{item.label}</span>
                        <span className="block text-xs text-slate-500">{item.desc}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </nav>

        <div className="lg:col-span-9">
          {tab === 'profile' && (
            <Card>
              <CardHeader title="Analyst Profile" subtitle={`Account email: ${user?.email} Â· Department: ${user?.department}`} />
              <CardBody>
                <form onSubmit={form.handleSubmit(handleSaveProfile)} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="an-name" className="label">Full Name</label>
                      <input id="an-name" type="text" {...form.register('name')} className={cn('input', form.formState.errors.name && 'input-error')} />
                      {form.formState.errors.name && <p className="field-error">{form.formState.errors.name.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="an-title" className="label">Job Title</label>
                      <input id="an-title" type="text" {...form.register('title')} className={cn('input', form.formState.errors.title && 'input-error')} />
                      {form.formState.errors.title && <p className="field-error">{form.formState.errors.title.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="an-email" className="label">Work Email (Managed by Admin)</label>
                      <input id="an-email" type="email" value={user?.email ?? ''} disabled className="input" />
                    </div>
                    <div>
                      <label htmlFor="an-role" className="label">RBAC Role (Read-only)</label>
                      <input id="an-role" type="text" value="Fraud Analyst" disabled className="input" />
                    </div>
                    <div>
                      <label htmlFor="an-phone" className="label">Contact Phone</label>
                      <input id="an-phone" type="tel" {...form.register('phone')} className={cn('input', form.formState.errors.phone && 'input-error')} />
                      {form.formState.errors.phone && <p className="field-error">{form.formState.errors.phone.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="an-tz" className="label">Timezone</label>
                      <select id="an-tz" {...form.register('timezone')} className="input">
                        {TIMEZONES.map((tz) => (
                          <option key={tz} value={tz}>{tz}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end border-t border-slate-100 pt-4">
                    <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>Save Profile</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          )}

          {tab === 'alerts' && (
            <Card>
              <CardHeader title="Alert Subscriptions" subtitle="Choose which operational fraud alerts notify you during your shift" />
              <CardBody className="space-y-4">
                <div className="divide-y divide-slate-100">
                  <Toggle label="Email Queue Alerts" description="Receive emails when a critical transaction enters your assigned queue." checked={notif.emailAlerts} onChange={(v) => setNotif({ ...notif, emailAlerts: v })} />
                  <Toggle label="In-App Alert Badges" description="Display live unread counts on the Alerts sidebar and topbar bell." checked={notif.pushAlerts} onChange={(v) => setNotif({ ...notif, pushAlerts: v })} />
                  <Toggle label="Critical Alerts Only" description="Filter personal alerts to high/critical risk scores only." checked={notif.criticalOnly} onChange={(v) => setNotif({ ...notif, criticalOnly: v })} />
                  <Toggle label="Shift Start Daily Digest" description="Receive a daily summary of pending cases at shift start." checked={notif.dailyDigest} onChange={(v) => setNotif({ ...notif, dailyDigest: v })} />
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <Button leftIcon={<Save className="h-4 w-4" />} onClick={handleSaveAlerts}>Save Alert Preferences</Button>
                </div>
              </CardBody>
            </Card>
          )}

          {tab === 'workspace' && (
            <Card>
              <CardHeader title="Workspace Display" subtitle="Customize how transaction and case tables render in your Analyst Workspace" />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="an-pagesize" className="label">Default Table Page Size</label>
                    <select id="an-pagesize" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="input">
                      {[5, 10, 20, 50].map((n) => (
                        <option key={n} value={n}>{n} rows</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="an-density" className="label">Row Density</label>
                    <select id="an-density" value={density} onChange={(e) => setDensity(e.target.value as TableDensity)} className="input">
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <Button leftIcon={<Save className="h-4 w-4" />} onClick={handleSaveWorkspace}>Save Display Options</Button>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
