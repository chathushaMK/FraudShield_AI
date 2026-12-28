/** FastAPI backend routes (v1). Ready for FastAPI JWT + RBAC integration. */
export const ENDPOINTS = {
  // Authentication & RBAC
  login: '/api/v1/auth/login',
  logout: '/api/v1/auth/logout',
  me: '/api/v1/auth/me',

  // Core Fraud & Analytics
  predictFraud: '/api/v1/predictions/fraud',
  transactions: '/api/v1/transactions',
  transaction: (id: string) => `/api/v1/transactions/${encodeURIComponent(id)}`,
  transactionStatus: (id: string) => `/api/v1/transactions/${encodeURIComponent(id)}/status`,
  dashboardSummary: '/api/v1/dashboard/summary',
  modelPerformance: '/api/v1/models/performance',
  promoteModel: '/api/v1/models/production',
  explainability: (transactionId: string) => `/api/v1/explainability/${encodeURIComponent(transactionId)}`,
  anomalies: '/api/v1/anomalies',
  reports: '/api/v1/reports',
  notifications: '/api/v1/notifications',

  // Admin Governance & Operations
  adminUsers: '/api/v1/admin/users',
  adminUser: (id: string) => `/api/v1/admin/users/${encodeURIComponent(id)}`,
  adminModels: '/api/v1/admin/models',
  adminRetrainModel: '/api/v1/admin/models/retrain',
  adminSystemConfig: '/api/v1/admin/system-config',
  adminAuditLogs: '/api/v1/admin/audit-logs',

  // Analyst Investigation Workspace
  analystCases: '/api/v1/analyst/cases',
  analystCase: (id: string) => `/api/v1/analyst/cases/${encodeURIComponent(id)}`,
  analystCaseNotes: (id: string) => `/api/v1/analyst/cases/${encodeURIComponent(id)}/notes`,
} as const;
