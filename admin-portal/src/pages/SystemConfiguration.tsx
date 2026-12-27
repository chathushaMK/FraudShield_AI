import { useEffect, useState } from 'react';
import { Globe, Lock, Save, Server, ShieldAlert } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import Toggle from '@shared/components/common/Toggle';
import { DemoNotice, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { SystemConfig } from '@shared/types/rbac';
import type { ThresholdSettings } from '@shared/types/settings';

export default function SystemConfiguration() {
  const { settings, updateSection } = useSettings();
  const { toast } = useToast();
  const state = useAsync(() => api.getSystemConfig(), []);

  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [thresholds, setThresholds] = useState<ThresholdSettings>(settings.thresholds);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (state.data) setConfig(state.data);
  }, [state.data]);

  useEffect(() => {
    setThresholds(settings.thresholds);
  }, [settings.thresholds]);

  const thresholdError =
    thresholds.medium >= thresholds.high
      ? 'Medium risk cutoff must be lower than High risk cutoff.'
      : thresholds.high >= thresholds.critical
        ? 'High risk cutoff must be lower than Critical risk cutoff.'
        : thresholds.autoBlock < thresholds.critical
          ? 'Auto-block threshold must be greater than or equal to Critical risk.'
          : null;

  const handleSaveThresholds = async () => {
    if (thresholdError) {
      toast({ title: 'Invalid thresholds', description: thresholdError, variant: 'error' });
      return;
    }
    updateSection('thresholds', thresholds);
    await api.recordAuditEvent({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'configuration',
      action: 'Updated global fraud risk thresholds',
      resource: 'system/thresholds',
      severity: 'warning',
      details: `Medium=${thresholds.medium}, High=${thresholds.high}, Critical=${thresholds.critical}, Decision=${thresholds.decision}%, AutoBlock=${thresholds.autoBlock}.`,
    });
    toast({ title: 'Thresholds saved', description: 'Global risk bands and decision cutoffs updated.', variant: 'success' });
  };

  const handleSavePlatformConfig = async () => {
    if (!config) return;
    if (config.apiRateLimitPerMin < 60 || config.sessionTimeoutMin < 5 || config.auditRetentionDays < 30) {
      toast({
        title: 'Validation error',
        description: 'Ensure rate limit â‰¥ 60/min, session timeout â‰¥ 5m, and audit retention â‰¥ 30 days.',
        variant: 'error',
      });
      return;
    }
    setSavingConfig(true);
    try {
      const updated = await api.updateSystemConfig(config);
      setConfig(updated);
      state.setData(() => updated);
      toast({
        title: 'System configuration saved',
        description: 'Platform policy changes applied and logged to the Audit Trail.',
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Save failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setSavingConfig(false);
    }
  };

  if (state.loading && !config) {
    return (
      <div>
        <PageHeader title="System Configuration" description="Configure platform-wide fraud rules, API limits, and security policies." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !config) {
    return (
      <div>
        <PageHeader title="System Configuration" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load system configuration.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Configuration"
        description="Admin-only governance controls for risk scoring thresholds, FastAPI endpoints, webhooks, and RBAC security policies."
      />

      <DemoNotice title="Demo configuration store">
        Changes here apply locally in your browser session and write to Audit Logs. Connect FastAPI to persist configuration across services via{' '}
        <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-xs">PUT /api/v1/admin/system-config</code>.
      </DemoNotice>

      {/* Global Fraud Risk Thresholds */}
      <Card>
        <CardHeader
          title="Global Fraud Alert Thresholds"
          subtitle="Risk band boundaries and classifier probability cutoffs applied across all Analyst views"
          icon={<ShieldAlert className="h-4 w-4 text-indigo-600" />}
        />
        <CardBody className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-slate-600">Risk Spectrum Preview (0â€“100)</p>
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="bg-emerald-500 transition-all" style={{ width: `${thresholds.medium}%` }} />
              <div className="bg-amber-500 transition-all" style={{ width: `${Math.max(0, thresholds.high - thresholds.medium)}%` }} />
              <div className="bg-orange-500 transition-all" style={{ width: `${Math.max(0, thresholds.critical - thresholds.high)}%` }} />
              <div className="bg-red-600 transition-all" style={{ width: `${Math.max(0, 100 - thresholds.critical)}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>Low: 0â€“{thresholds.medium - 1}</span>
              <span>Medium: {thresholds.medium}â€“{thresholds.high - 1}</span>
              <span>High: {thresholds.high}â€“{thresholds.critical - 1}</span>
              <span>Critical: {thresholds.critical}â€“100</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {(
              [
                { key: 'medium', label: 'Medium Cutoff', min: 10, max: 50, suffix: '' },
                { key: 'high', label: 'High Cutoff', min: 35, max: 80, suffix: '' },
                { key: 'critical', label: 'Critical Cutoff', min: 65, max: 95, suffix: '' },
                { key: 'decision', label: 'Decision Prob.', min: 20, max: 90, suffix: '%' },
                { key: 'autoBlock', label: 'Auto-Block Score', min: 75, max: 100, suffix: '' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor={`sys-th-${item.key}`} className="text-xs font-medium text-slate-700">
                    {item.label}
                  </label>
                  <span className="num rounded bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-900 ring-1 ring-slate-200">
                    {thresholds[item.key]}
                    {item.suffix}
                  </span>
                </div>
                <input
                  id={`sys-th-${item.key}`}
                  type="range"
                  min={item.min}
                  max={item.max}
                  value={thresholds[item.key]}
                  onChange={(e) => setThresholds((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))}
                  className="w-full cursor-pointer"
                />
              </div>
            ))}
          </div>

          {thresholdError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{thresholdError}</p>
          )}

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button disabled={Boolean(thresholdError)} leftIcon={<Save className="h-4 w-4" />} onClick={handleSaveThresholds}>
              Save Fraud Thresholds
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* FastAPI & Platform Security Controls */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="FastAPI & Webhook Integration"
            subtitle="Backend scoring service connection and outbound alert hooks"
            icon={<Server className="h-4 w-4 text-indigo-600" />}
          />
          <CardBody className="space-y-4">
            <div>
              <label htmlFor="sys-api-url" className="label">
                FastAPI Base URL
              </label>
              <input
                id="sys-api-url"
                type="url"
                value={config.apiBaseUrl}
                onChange={(e) => setConfig({ ...config, apiBaseUrl: e.target.value })}
                className="input font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sys-rate-limit" className="label">
                  API Rate Limit (req / min)
                </label>
                <input
                  id="sys-rate-limit"
                  type="number"
                  min={60}
                  max={50000}
                  value={config.apiRateLimitPerMin}
                  onChange={(e) => setConfig({ ...config, apiRateLimitPerMin: Number(e.target.value) })}
                  className="input num"
                />
              </div>
              <div>
                <label htmlFor="sys-retention" className="label">
                  Audit Log Retention (days)
                </label>
                <input
                  id="sys-retention"
                  type="number"
                  min={30}
                  max={3650}
                  value={config.auditRetentionDays}
                  onChange={(e) => setConfig({ ...config, auditRetentionDays: Number(e.target.value) })}
                  className="input num"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sys-webhook" className="label">
                Critical Alert Webhook URL
              </label>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="sys-webhook"
                  type="url"
                  value={config.webhookUrl}
                  disabled={!config.webhookEnabled}
                  onChange={(e) => setConfig({ ...config, webhookUrl: e.target.value })}
                  className="input pl-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
              <Toggle
                label="Outbound Alert Webhooks"
                description="POST JSON payloads to downstream SIEM / PagerDuty endpoints on critical alerts."
                checked={config.webhookEnabled}
                onChange={(v) => setConfig({ ...config, webhookEnabled: v })}
              />
              <Toggle
                label="Real-Time Transaction Scoring"
                description="Score incoming payment authorizations synchronously before settlement."
                checked={config.realtimeScoringEnabled}
                onChange={(v) => setConfig({ ...config, realtimeScoringEnabled: v })}
              />
            </div>
          </CardBody>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title="Security & Access Governance"
            subtitle="RBAC enforcement, session lifecycle and automated mitigation rules"
            icon={<Lock className="h-4 w-4 text-indigo-600" />}
          />
          <CardBody className="flex flex-1 flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div>
                <label htmlFor="sys-timeout" className="label">
                  Idle Session Timeout (minutes)
                </label>
                <input
                  id="sys-timeout"
                  type="number"
                  min={5}
                  max={480}
                  value={config.sessionTimeoutMin}
                  onChange={(e) => setConfig({ ...config, sessionTimeoutMin: Number(e.target.value) })}
                  className="input num max-w-xs"
                />
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                <Toggle
                  label="Strict Role-Based Access Control (RBAC)"
                  description="Deny cross-role route access with HTTP 403 and log unauthorized attempts."
                  checked={config.strictRbacEnforcement}
                  onChange={(v) => setConfig({ ...config, strictRbacEnforcement: v })}
                />
                <Toggle
                  label="Automated Card Auto-Block"
                  description="Automatically block transactions exceeding the Auto-Block score threshold."
                  checked={config.autoBlockEnabled}
                  onChange={(v) => setConfig({ ...config, autoBlockEnabled: v })}
                />
                <Toggle
                  label="Maintenance Mode (Read-Only Analysts)"
                  description="Temporarily pause analyst case mutations during backend model migrations."
                  checked={config.maintenanceMode}
                  onChange={(v) => setConfig({ ...config, maintenanceMode: v })}
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button loading={savingConfig} leftIcon={<Save className="h-4 w-4" />} onClick={handleSavePlatformConfig}>
                Save Platform Config
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
