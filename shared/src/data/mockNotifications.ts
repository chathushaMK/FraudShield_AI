import type { AppNotification } from '@shared/types';
import { formatCurrency } from '@shared/utils/format';
import { mockTransactions } from './mockTransactions';

const minutesAgo = (m: number): string => new Date(Date.now() - m * 60_000).toISOString();

function buildNotifications(): AppNotification[] {
  const fraud = mockTransactions.filter((t) => t.status === 'fraudulent').slice(0, 3);
  const review = mockTransactions.find((t) => t.status === 'under_review');
  const anomaly = mockTransactions.find((t) => t.anomalyScore >= 0.7 && t.status !== 'fraudulent');

  const items: AppNotification[] = fraud.map((t, i) => ({
    id: `NTF-F${i}`,
    type: 'fraud',
    title: 'High-risk transaction blocked',
    message: `${t.id} Â· ${formatCurrency(t.amount)} at ${t.merchant} scored ${t.riskScore}/100.`,
    createdAt: t.timestamp,
    read: i > 1,
    transactionId: t.id,
  }));

  if (anomaly) {
    items.push({
      id: 'NTF-A1',
      type: 'anomaly',
      title: 'New anomaly pattern detected',
      message: `Isolation Forest flagged ${anomaly.id} with anomaly score ${anomaly.anomalyScore.toFixed(2)}.`,
      createdAt: minutesAgo(95),
      read: false,
      transactionId: anomaly.id,
      link: '/anomaly-detection',
    });
  }

  if (review) {
    items.push({
      id: 'NTF-R1',
      type: 'review',
      title: 'Transaction awaiting analyst review',
      message: `${review.id} has been in the review queue for over 2 hours.`,
      createdAt: minutesAgo(140),
      read: false,
      transactionId: review.id,
    });
  }

  items.push(
    {
      id: 'NTF-M1',
      type: 'model',
      title: 'XGBoost v3.0.1 promoted to production',
      message: 'Shadow evaluation completed: F1 0.882, PR-AUC 0.879 (demo metrics).',
      createdAt: minutesAgo(60 * 26),
      read: true,
      link: '/model-performance',
    },
    {
      id: 'NTF-S1',
      type: 'system',
      title: 'Weekly fraud report ready',
      message: 'The weekly transaction statistics report is available for export.',
      createdAt: minutesAgo(60 * 50),
      read: true,
      link: '/reports',
    },
  );

  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const mockNotifications: AppNotification[] = buildNotifications();
