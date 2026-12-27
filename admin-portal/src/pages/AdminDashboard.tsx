import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Cpu,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import KPICard from '@shared/components/dashboard/KPICard';
import { FraudStatusPieChart, TransactionVolumeChart } from '@shared/components/charts/OverviewCharts';
import { DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { api } from '@shared/services';
import { formatNumber, formatPercent, formatRelative } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const STAGE_STYLE = {
  production: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  shadow: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  staging: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  archived: 'bg-slate-100 text-slate-600 ring-slate-500/20',
} as const;

const SEVERITY_DOT = {
  info: 'bg-brand-500',
  warning: 'bg-amber-500',
  critical: 'bg-red-600',
} as const;

export default function AdminDashboard() {
  const navigate = useNavigate();

  const state = useAsync(async () => {
    const [summary, users, registry, models, auditLogs] = await Promise.all([
      api.getDashboardSummary(),
      api.getUsers(),
      api.getModelRegistry(),
      api.getModelPerformance(),
      api.getAuditLogs(),
    ]);
    return { summary, users, registry, models, auditLogs };
  }, []);

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="Admin Dashboard" description="Platform governance, RBAC directory, model fleet health and audit telemetry." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="Admin Dashboard" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load admin overview.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const { summary, users, registry, models, auditLogs } = state.data;
  const activeUsers = users.filter((u) => u.status === 'active').length;
  const adminCount = users.filter((u) => u.role === 'admin').length;
  const analystCount = users.filter((u) => u.role === 'analyst').length;
  const prodModel = models.models.find((m) => m.name === models.productionModel) ?? models.models[0];
  const criticalEvents = auditLogs.filter((e) => e.severity === 'critical').length;
  const totalTxKpi = summary.kpis.find((k) => k.id === 'total');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Administration Dashboard"
        description="Executive oversight of RBAC user access, ML scoring infrastructure, global fraud exposure, and security audit telemetry."
        badge={<DemoPill label="Admin Governance" />}
        actions={
          <>
            <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={state.reload}>
              Refresh
            </Button>
            <Button size="sm" leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />} onClick={() => navigate('/admin/system-config')}>
              System Config
            </Button>
          </>
        }
      />

      {/* Admin Governance KPI Strip */}
      <section aria-label="Platform KPIs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard
          title="Active Platform Users"
          value={formatNumber(activeUsers)}
          icon={<Users className="h-5 w-5" />}
          iconBgClassName="bg-indigo-50 text-indigo-600"
          caption={`${adminCount} Admins Â· ${analystCount} Analysts`}
        />
        <KPICard
          title="Transactions Monitored (30D)"
          value={formatNumber(totalTxKpi?.value ?? 0)}
          icon={<Activity className="h-5 w-5" />}
          iconBgClassName="bg-brand-50 text-brand-600"
          change={totalTxKpi?.change}
          positiveIsGood
          trend={totalTxKpi?.trend}
          caption="vs previous 30 days"
        />
        <KPICard
          title={`Active Model (${prodModel.name})`}
          value={`F1 ${formatPercent(prodModel.metrics.f1 * 100, 1)}`}
          icon={<Cpu className="h-5 w-5" />}
          iconBgClassName="bg-emerald-50 text-emerald-600"
          caption={`${prodModel.inferenceMs} ms avg inference (demo)`}
        />
        <KPICard
          title="Audit Events Tracked"
          value={formatNumber(auditLogs.length)}
          icon={<ShieldAlert className="h-5 w-5" />}
          iconBgClassName="bg-red-50 text-red-600"
          caption={`${criticalEvents} critical governance events`}
        />
      </section>

      {/* Primary Charts */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TransactionVolumeChart data={summary.dailyVolume} />
        </div>
        <div className="xl:col-span-1">
          <FraudStatusPieChart data={summary.statusBreakdown} />
        </div>
      </section>

      {/* Model Fleet & Recent Audit Trail */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-6">
          <CardHeader
            title="Deployed ML Model Fleet"
            subtitle="Current stage and traffic allocation across registered models"
            icon={<Cpu className="h-4 w-4 text-indigo-600" />}
            actions={
              <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => navigate('/admin/models')}>
                Manage Models
              </Button>
            }
          />
          <CardBody className="divide-y divide-slate-100 p-0">
            {registry.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{item.name}</span>
                    <span className="font-mono text-xs text-slate-500">{item.version}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Dataset <span className="font-mono">{item.datasetVersion}</span> Â· {item.inferenceMs} ms Â· Owner: {item.owner}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="num text-xs font-medium text-slate-600">{item.trafficPercent}% traffic</span>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
                      STAGE_STYLE[item.stage],
                    )}
                  >
                    {item.stage}
                  </span>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card className="xl:col-span-6">
          <CardHeader
            title="Recent Audit Trail"
            subtitle="Latest authentication, model deployment, and configuration events"
            icon={<ScrollText className="h-4 w-4 text-indigo-600" />}
            actions={
              <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => navigate('/admin/audit-logs')}>
                Full Audit Log
              </Button>
            }
          />
          <CardBody className="divide-y divide-slate-100 p-0">
            {auditLogs.slice(0, 6).map((entry) => (
              <div key={entry.id} className="flex items-start gap-3 px-5 py-3">
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', SEVERITY_DOT[entry.severity])} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{entry.action}</p>
                    <span className="text-[11px] text-slate-400">{formatRelative(entry.timestamp)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {entry.actorName} ({entry.actorRole}) Â· <span className="font-mono">{entry.resource}</span>
                  </p>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      </section>

      {/* Quick Admin Shortcuts */}
      <Card>
        <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900">Administrative Quick Actions</p>
            <p className="text-xs text-slate-500">Jump directly into high-frequency platform governance workflows.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/users')}>
              Manage Users & Roles
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/fraud-monitoring')}>
              Fraud Monitoring
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/model-performance')}>
              Compare Model Metrics
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/reports')}>
              Compliance Reports
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
