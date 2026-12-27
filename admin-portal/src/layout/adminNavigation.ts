import {
  BarChart3,
  Cpu,
  FileBarChart,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface AdminNavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  section: 'Platform' | 'ML Governance' | 'System & Compliance';
  description: string;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { path: '/admin/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard, section: 'Platform', description: 'Platform health, governance KPIs and system overview' },
  { path: '/admin/users', label: 'User Management', icon: Users, section: 'Platform', description: 'Manage RBAC accounts, roles and access status' },
  { path: '/admin/fraud-monitoring', label: 'Fraud Monitoring', icon: ShieldAlert, section: 'Platform', description: 'Platform-wide fraud oversight and high-risk alerts' },
  { path: '/admin/models', label: 'ML Model Management', icon: Cpu, section: 'ML Governance', description: 'Model registry, stage promotion and retraining pipelines' },
  { path: '/admin/model-performance', label: 'Model Performance', icon: BarChart3, section: 'ML Governance', description: 'Offline evaluation metrics, confusion matrices and experiments' },
  { path: '/admin/reports', label: 'Reports & Analytics', icon: FileBarChart, section: 'System & Compliance', description: 'Executive summaries, loss prevention and CSV exports' },
  { path: '/admin/system-config', label: 'System Configuration', icon: SlidersHorizontal, section: 'System & Compliance', description: 'Global risk thresholds, API rate limits and platform policies' },
  { path: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText, section: 'System & Compliance', description: 'Immutable security and administrative audit trail' },
  { path: '/admin/settings', label: 'Settings', icon: Settings, section: 'System & Compliance', description: 'Administrator account, notifications and UI preferences' },
];

export const ADMIN_NAV_SECTIONS: AdminNavItem['section'][] = ['Platform', 'ML Governance', 'System & Compliance'];

export function findAdminNavItem(pathname: string): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
}
