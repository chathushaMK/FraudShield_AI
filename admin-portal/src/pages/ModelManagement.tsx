import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Gauge,
  HardDrive,
  Play,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import { DemoNotice, DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { ModelRegistryItem, ModelStage } from '@shared/types/rbac';
import { formatDateTime } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const STAGE_BADGE: Record<ModelStage, string> = {
  production: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  shadow: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  staging: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  archived: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

export default function ModelManagement() {
  const navigate = useNavigate();
  const { settings, updateSection } = useSettings();
  const { toast } = useToast();
  const state = useAsync(() => api.getModelRegistry(), []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [retraining, setRetraining] = useState<string | null>(null);

  const handleChangeStage = async (item: ModelRegistryItem, stage: ModelStage) => {
    setBusyId(item.id);
    try {
      const updated = await api.updateModelStage(item.id, stage);
      state.setData(() => updated);
      if (stage === 'production' && item.name !== 'Isolation Forest') {
        updateSection('model', { ...settings.model, activeModel: item.name });
      }
      toast({
        title: `Model moved to ${stage}`,
        description: `${item.name} (${item.version}) lifecycle stage updated and logged to Audit Trail.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Stage transition failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRetrain = async (item: ModelRegistryItem) => {
    setRetraining(item.id);
    try {
      const { jobId } = await api.triggerModelRetrain(item.name);
      toast({
        title: 'Retraining pipeline queued (Demo)',
        description: `Job ${jobId} started for ${item.name}. View results in Model Performance.`,
        variant: 'info',
      });
    } catch (err) {
      toast({ title: 'Retrain trigger failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setRetraining(null);
    }
  };

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="ML Model Management" description="Manage registered fraud detection models, traffic routing, and retraining jobs." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="ML Model Management" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load model registry.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ML Model Management"
        description="Deploy, promote, shadow-test, and retrain FraudShield AI classifiers and anomaly detectors."
        badge={<DemoPill label="Demo Registry" />}
        actions={
          <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => navigate('/admin/model-performance')}>
            View Model Performance
          </Button>
        }
      />

      <DemoNotice title="Simulated ML lifecycle controls">
        Stage promotions and retraining triggers run against the frontend mock registry and record audit events. When connected to FastAPI, these
        actions will invoke <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-xs">/api/v1/admin/models</code> and{' '}
        <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-xs">/api/v1/admin/models/retrain</code>.
      </DemoNotice>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {state.data.map((item) => {
          const isProd = item.stage === 'production';
          const isUnsupervised = item.name === 'Isolation Forest';
          return (
            <Card key={item.id} className={cn(isProd && 'border-emerald-300/80')}>
              <CardHeader
                title={
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{item.name}</span>
                    <span className="font-mono text-xs font-normal text-slate-500">{item.version}</span>
                  </div>
                }
                subtitle={`Registry ID: ${item.id} Â· Owner: ${item.owner}`}
                icon={<Cpu className={cn('h-4 w-4', isProd ? 'text-emerald-600' : 'text-indigo-600')} />}
                actions={
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
                      STAGE_BADGE[item.stage],
                    )}
                  >
                    {isProd && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {item.stage}
                  </span>
                }
              />
              <CardBody className="space-y-4">
                <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="flex items-center gap-1 text-slate-500">
                      <Gauge className="h-3.5 w-3.5" /> Latency
                    </dt>
                    <dd className="num mt-0.5 font-semibold text-slate-900">{item.inferenceMs} ms</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="flex items-center gap-1 text-slate-500">
                      <HardDrive className="h-3.5 w-3.5" /> Artifact
                    </dt>
                    <dd className="num mt-0.5 font-semibold text-slate-900">{item.artifactSizeMb} MB</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="text-slate-500">Dataset</dt>
                    <dd className="mt-0.5 truncate font-mono font-semibold text-slate-900">{item.datasetVersion}</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="flex items-center gap-1 text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5" /> Guardrail
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{item.autoRollbackEnabled ? 'Auto-rollback' : 'Manual'}</dd>
                  </div>
                </dl>

                {/* Traffic Allocation Bar */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Live Scoring Traffic</span>
                    <span className="num font-semibold text-slate-800">{item.trafficPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn('h-full rounded-full transition-all', isProd ? 'bg-emerald-600' : 'bg-indigo-400')}
                      style={{ width: `${item.trafficPercent}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">Last deployed: {formatDateTime(item.lastDeployed)}</p>
                </div>

                {/* Lifecycle Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isProd && (
                      <Button
                        size="sm"
                        loading={busyId === item.id}
                        leftIcon={<Rocket className="h-3.5 w-3.5" />}
                        onClick={() => handleChangeStage(item, 'production')}
                      >
                        Promote to Production
                      </Button>
                    )}
                    {!isUnsupervised && item.stage !== 'shadow' && !isProd && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === item.id}
                        onClick={() => handleChangeStage(item, 'shadow')}
                      >
                        Run Shadow
                      </Button>
                    )}
                    {!isProd && item.stage !== 'archived' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === item.id}
                        onClick={() => handleChangeStage(item, 'archived')}
                      >
                        Archive
                      </Button>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={retraining === item.id}
                    leftIcon={<Play className="h-3.5 w-3.5" />}
                    onClick={() => handleRetrain(item)}
                  >
                    Trigger Retrain
                  </Button>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
