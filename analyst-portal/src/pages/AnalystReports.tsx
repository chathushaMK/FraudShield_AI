import { useState } from 'react';
import { Briefcase, Download } from 'lucide-react';
import Button from '@shared/components/common/Button';
import { Card, CardBody } from '@shared/components/common/Card';
import ReportsView from '@shared/components/reports/ReportsView';
import { api } from '@shared/services';
import { useToast } from '@shared/context/ToastContext';
import { exportCsv } from '@shared/utils/csv';

export default function AnalystReports() {
  const { toast } = useToast();
  const [exportingCases, setExportingCases] = useState(false);

  const handleExportCases = async () => {
    setExportingCases(true);
    try {
      const cases = await api.getCases();
      exportCsv(`fraudshield-investigation-cases-${new Date().toISOString().slice(0, 10)}.csv`, cases, [
        { header: 'Case ID', value: (c) => c.id },
        { header: 'Title', value: (c) => c.title },
        { header: 'Transaction ID', value: (c) => c.transactionId },
        { header: 'Merchant', value: (c) => c.merchant },
        { header: 'Amount (USD)', value: (c) => c.amount.toFixed(2) },
        { header: 'Risk Score', value: (c) => c.riskScore },
        { header: 'Priority', value: (c) => c.priority },
        { header: 'Status', value: (c) => c.status },
        { header: 'Assignee', value: (c) => c.assignee },
        { header: 'Updated At', value: (c) => c.updatedAt },
      ]);
      toast({
        title: 'Investigation case report exported',
        description: `Downloaded ${cases.length} case records to CSV.`,
        variant: 'success',
      });
    } finally {
      setExportingCases(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-brand-200/80 bg-brand-50/40">
        <CardBody className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
              <Briefcase className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Operational Investigation Case Export</p>
              <p className="text-xs text-slate-600">
                Export your Fraud Operations investigation case queue alongside daily, weekly, and monthly fraud trend reports below.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={exportingCases}
            leftIcon={<Briefcase className="h-4 w-4 text-brand-600" />}
            rightIcon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportCases}
          >
            Export Cases CSV
          </Button>
        </CardBody>
      </Card>

      <ReportsView />
    </div>
  );
}
