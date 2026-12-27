import { useState } from 'react';
import { Download, ScrollText, ShieldCheck } from 'lucide-react';
import Button from '@shared/components/common/Button';
import { Card, CardBody } from '@shared/components/common/Card';
import ReportsView from '@shared/components/reports/ReportsView';
import { api } from '@shared/services';
import { useToast } from '@shared/context/ToastContext';
import { exportCsv } from '@shared/utils/csv';

export default function AdminReports() {
  const { toast } = useToast();
  const [exportingAudit, setExportingAudit] = useState(false);

  const handleExportGovernancePack = async () => {
    setExportingAudit(true);
    try {
      const logs = await api.getAuditLogs();
      exportCsv(`fraudshield-governance-audit-${new Date().toISOString().slice(0, 10)}.csv`, logs, [
        { header: 'Event ID', value: (r) => r.id },
        { header: 'Timestamp', value: (r) => r.timestamp },
        { header: 'Actor', value: (r) => r.actorName },
        { header: 'Email', value: (r) => r.actorEmail },
        { header: 'Role', value: (r) => r.actorRole },
        { header: 'Category', value: (r) => r.category },
        { header: 'Severity', value: (r) => r.severity },
        { header: 'Action', value: (r) => r.action },
        { header: 'Resource', value: (r) => r.resource },
        { header: 'Details', value: (r) => r.details },
      ]);
      toast({
        title: 'Governance pack exported',
        description: `Downloaded ${logs.length} security audit records to CSV.`,
        variant: 'success',
      });
    } finally {
      setExportingAudit(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-indigo-200/80 bg-indigo-50/40">
        <CardBody className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Executive Compliance & Audit Export</p>
              <p className="text-xs text-slate-600">
                Download the complete RBAC and model governance audit log alongside daily, weekly, and monthly fraud reports below.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={exportingAudit}
            leftIcon={<ScrollText className="h-4 w-4 text-indigo-600" />}
            rightIcon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportGovernancePack}
          >
            Export Audit CSV
          </Button>
        </CardBody>
      </Card>

      <ReportsView />
    </div>
  );
}
