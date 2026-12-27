import {
  Bell,
  BrainCircuit,
  Briefcase,
  FileBarChart,
  LayoutDashboard,
  ListOrdered,
  Radar,
  ScanSearch,
  UserCog,
  type LucideIcon,
} from 'lucide-react';

export interface AnalystNavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  section: 'Live Triage' | 'Investigation & AI' | 'Reports & Profile';
  description: string;
}

export const ANALYST_NAV_ITEMS: AnalystNavItem[] = [
  { path: '/analyst/dashboard', label: 'Analyst Dashboard', icon: LayoutDashboard, section: 'Live Triage', description: 'Active alert queue, assigned cases and review workload' },
  { path: '/analyst/transactions', label: 'Transactions', icon: ListOrdered, section: 'Live Triage', description: 'Inspect transactions and mark as legitimate or fraudulent' },
  { path: '/analyst/fraud-detection', label: 'Fraud Detection', icon: ScanSearch, section: 'Live Triage', description: 'Score and simulate individual transaction vectors' },
  { path: '/analyst/cases', label: 'Investigation Cases', icon: Briefcase, section: 'Investigation & AI', description: 'Track open fraud investigations, notes and escalations' },
  { path: '/analyst/anomaly-detection', label: 'Anomaly Detection', icon: Radar, section: 'Investigation & AI', description: 'Unsupervised Isolation Forest outlier monitoring' },
  { path: '/analyst/explainability', label: 'Explainable AI (SHAP)', icon: BrainCircuit, section: 'Investigation & AI', description: 'Inspect SHAP feature attributions per transaction' },
  { path: '/analyst/alerts', label: 'Alerts & Notifications', icon: Bell, section: 'Investigation & AI', description: 'Triage real-time fraud, anomaly and queue alerts' },
  { path: '/analyst/reports', label: 'Reports', icon: FileBarChart, section: 'Reports & Profile', description: 'Operational fraud reports and CSV exports' },
  { path: '/analyst/profile', label: 'Profile Settings', icon: UserCog, section: 'Reports & Profile', description: 'Personal analyst profile, alert preferences and display options' },
];

export const ANALYST_NAV_SECTIONS: AnalystNavItem['section'][] = ['Live Triage', 'Investigation & AI', 'Reports & Profile'];

export function findAnalystNavItem(pathname: string): AnalystNavItem | undefined {
  return ANALYST_NAV_ITEMS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
}
