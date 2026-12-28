import type { CasePriority, CaseStatus, InvestigationCase } from '@shared/types/rbac';
import { mockTransactions } from './mockTransactions';

const ANALYSTS = ['Marcus Chen', 'Priya Nair', 'Sophia Alverez'] as const;

const CASE_TEMPLATES: { title: string; status: CaseStatus; priority: CasePriority; summary: string }[] = [
  {
    title: 'High-value cross-border crypto exchange purchase',
    status: 'escalated',
    priority: 'critical',
    summary: 'Sharp negative shift in V14 and V12 paired with unfamiliar foreign IP location and elevated Isolation Forest score.',
  },
  {
    title: 'Rapid low-value card testing pattern',
    status: 'in_progress',
    priority: 'high',
    summary: 'Small authorization probe on digital goods merchant consistent with automated BIN verification attempts.',
  },
  {
    title: 'Unusual online luxury boutique checkout',
    status: 'open',
    priority: 'critical',
    summary: 'Transaction amount exceeds 99th percentile for cardholder profile with strong positive V4/V11 SHAP impact.',
  },
  {
    title: 'Late-night ATM withdrawal anomaly',
    status: 'in_progress',
    priority: 'high',
    summary: 'Flagged by Isolation Forest during off-peak window (02:00â€“04:00) outside typical domestic geography.',
  },
  {
    title: 'Suspected account takeover on electronics store',
    status: 'open',
    priority: 'high',
    summary: 'Online checkout triggered both XGBoost fraud alert and anomaly detector simultaneously.',
  },
  {
    title: 'Borderline travel booking verification',
    status: 'open',
    priority: 'medium',
    summary: 'Moderate risk score; awaiting cardholder confirmation of international itinerary.',
  },
  {
    title: 'Gift card velocity alert investigation',
    status: 'resolved_fraud',
    priority: 'critical',
    summary: 'Confirmed fraudulent purchase; card blocked and chargeback workflow initiated.',
  },
  {
    title: 'Verified corporate equipment purchase',
    status: 'resolved_legitimate',
    priority: 'low',
    summary: 'Cardholder confirmed high-value order via callback; whitelisted merchant pattern.',
  },
];

function buildMockCases(): InvestigationCase[] {
  const candidates = mockTransactions.filter((t) => t.status !== 'legitimate').slice(0, CASE_TEMPLATES.length);

  return CASE_TEMPLATES.map((tpl, idx) => {
    const txn = candidates[idx] ?? mockTransactions[idx];
    const assignee = ANALYSTS[idx % ANALYSTS.length];
    const createdAt = txn.timestamp;
    const updatedAt = new Date(new Date(txn.timestamp).getTime() + (idx + 1) * 1_800_000).toISOString();

    return {
      id: `CASE-2026-${101 + idx}`,
      title: tpl.title,
      transactionId: txn.id,
      merchant: txn.merchant,
      amount: txn.amount,
      riskScore: txn.riskScore,
      priority: tpl.priority,
      status: tpl.status,
      assignee,
      createdAt,
      updatedAt,
      summary: tpl.summary,
      notes: [
        {
          id: `NOTE-${idx}-1`,
          author: assignee,
          createdAt: updatedAt,
          content:
            tpl.status === 'resolved_fraud'
              ? 'Confirmed fraud with issuing bank. Card terminated and rule feedback logged.'
              : tpl.status === 'resolved_legitimate'
                ? 'Customer verified transaction via out-of-band SMS challenge. Closed as false positive.'
                : 'Initial SHAP attribution review complete; monitoring linked card activity for velocity spikes.',
        },
      ],
    };
  });
}

export const mockCases: InvestigationCase[] = buildMockCases();
