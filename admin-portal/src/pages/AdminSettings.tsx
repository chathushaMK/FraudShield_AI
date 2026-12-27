import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Bell, RotateCcw, Save, Sliders, User } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import Toggle from '@shared/components/common/Toggle';
import { useAuth } from '@shared/context/AuthContext';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import type { NotificationSettings, TableDensity } from '@shared/types/settings';
import { cn } from '@shared/utils/cn';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  title: z.string().trim().min(2, 'Title is required'),
  department: z.string().trim().min(2, 'Department is required'),
  phone: z.string().trim().min(6, 'Enter a valid phone number'),
  timezone: z.string().min(2),
});

type ProfileForm = z.infer<typeof profileSchema>;

const TIMEZONES = ['UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Asia/Singapore', 'Asia/Colombo'];

export default function AdminSettings() {
  const { user, updateCurrentUser } = useAuth();
  const { settings, updateSection, resetSettings } = useSettings();
  const { toast } = useToast();

  const [tab, setTab] = useState<'profile' | 'notifications' | 'display'>('profile');
  const [notif, setNotif] = useState<NotificationSettings>(settings.notifications);
  const [pageSize, setPageSize] = useState(settings.preferences.pageSize);
  const [density, setDensity] = useState<TableDensity>(settings.preferences.density);

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? 'Elena Vance',
      title: user?.title ?? 'Platform Security Admin',
      department: user?.department ?? 'Risk Engineering',
      phone: settings.profile.phone,
      timezone: settings.profile.timezone,
    },
  });

  const saveProfile = (values: ProfileForm) => {
    updateCurrentUser({ name: values.name, title: values.title, department: values.department });
    updateSection('profile', {
      ...settings.profile,
      fullName: values.name,
      role: values.title,
      phone: values.phone,
      timezone: values.timezone,
    });
    toast({ title: 'Admin profile saved', description: 'Account identity updated across the Admin Console.', variant: 'success' });
  };

  const saveNotifications = () => {
    updateSection('notifications', notif);
    toast({ title: 'Notifications updated', description: 'Admin alert channels saved locally.', variant: 'success' });
  };

  const saveDisplay = () => {
    updateSection('preferences', { ...settings.preferences, pageSize, density });
    toast({ title: 'Display preferences saved', description: 'Table density and pagination defaults updated.', variant: 'success' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Settings"
        description="Manage your administrator profile, personal notification routing, and console display preferences."
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              resetSettings();
              toast({ title: 'Defaults restored', description: 'Local preferences reset to default values.', variant: 'info' });
            }}
          >
            Reset Defaults
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <nav className="lg:col-span-3">
          <Card className="p-2">
            <ul className="space-y-1">
              {(
                [
                  { id: 'profile', label: 'Admin Profile', icon: User, desc: 'Name, title and timezone' },
                  { id: 'notifications', label: 'Notifications', icon: Bell, desc: 'Governance alert channels' },
                  { id: 'display', label: 'Display Preferences', icon: Sliders, desc: 'Density and table paging' },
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
                        tab === item.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50',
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
              <CardHeader title="Administrator Profile" subtitle={`Signed in as ${user?.email} (Role: ADMIN)`} />
              <CardBody>
                <form onSubmit={form.handleSubmit(saveProfile)} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="adm-name" className="label">Full Name</label>
                      <input id="adm-name" type="text" {...form.register('name')} className={cn('input', form.formState.errors.name && 'input-error')} />
                      {form.formState.errors.name && <p className="field-error">{form.formState.errors.name.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="adm-title" className="label">Title</label>
                      <input id="adm-title" type="text" {...form.register('title')} className={cn('input', form.formState.errors.title && 'input-error')} />
                      {form.formState.errors.title && <p className="field-error">{form.formState.errors.title.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="adm-dept" className="label">Department</label>
                      <input id="adm-dept" type="text" {...form.register('department')} className={cn('input', form.formState.errors.department && 'input-error')} />
                      {form.formState.errors.department && <p className="field-error">{form.formState.errors.department.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="adm-phone" className="label">On-Call Phone</label>
                      <input id="adm-phone" type="tel" {...form.register('phone')} className={cn('input', form.formState.errors.phone && 'input-error')} />
                      {form.formState.errors.phone && <p className="field-error">{form.formState.errors.phone.message}</p>}
                    </div>
                    <div>
                      <label htmlFor="adm-tz" className="label">Timezone</label>
                      <select id="adm-tz" {...form.register('timezone')} className="input">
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

          {tab === 'notifications' && (
            <Card>
              <CardHeader title="Admin Alert Channels" subtitle="Control how critical platform and governance notifications reach you" />
              <CardBody className="space-y-4">
                <div className="divide-y divide-slate-100">
                  <Toggle label="Email Governance Alerts" description="Notify on model promotions, RBAC changes, and threshold updates." checked={notif.emailAlerts} onChange={(v) => setNotif({ ...notif, emailAlerts: v })} />
                  <Toggle label="SMS Critical Escalations" description="Send SMS alerts for unauthorized route blocks or system anomalies." checked={notif.smsAlerts} onChange={(v) => setNotif({ ...notif, smsAlerts: v })} />
                  <Toggle label="Daily Executive Digest" description="Receive daily platform volume and loss prevention summary." checked={notif.dailyDigest} onChange={(v) => setNotif({ ...notif, dailyDigest: v })} />
                  <Toggle label="Weekly Compliance Bundle" description="Email weekly audit and model evaluation reports." checked={notif.weeklyReport} onChange={(v) => setNotif({ ...notif, weeklyReport: v })} />
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <Button leftIcon={<Save className="h-4 w-4" />} onClick={saveNotifications}>Save Notifications</Button>
                </div>
              </CardBody>
            </Card>
          )}

          {tab === 'display' && (
            <Card>
              <CardHeader title="Console Display Preferences" subtitle="Configure default table pagination and density" />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="adm-pagesize" className="label">Default Rows Per Page</label>
                    <select id="adm-pagesize" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="input">
                      {[5, 10, 20, 50].map((n) => (
                        <option key={n} value={n}>{n} rows</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="adm-density" className="label">Table Density</label>
                    <select id="adm-density" value={density} onChange={(e) => setDensity(e.target.value as TableDensity)} className="input">
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <Button leftIcon={<Save className="h-4 w-4" />} onClick={saveDisplay}>Save Preferences</Button>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
