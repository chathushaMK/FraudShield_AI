import type { ClassifierName, TransactionStatus } from './index';

/* =========================================================================
 * RBAC, Auth, Admin Governance & Analyst Case Management types
 * Structured to map cleanly onto future FastAPI JWT + RBAC endpoints.
 * ========================================================================= */

export type UserRole = 'admin' | 'analyst';
export type UserAccountStatus = 'active' | 'suspended' | 'invited';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  department: string;
  avatarInitials: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: 'bearer';
  user: AuthUser;
}

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  department: string;
  status: UserAccountStatus;
  mfaEnabled: boolean;
  lastActive: string;
  createdAt: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  role: UserRole;
  title: string;
  department: string;
  mfaEnabled: boolean;
}

export type AuditCategory = 'auth' | 'user_management' | 'model_ops' | 'configuration' | 'investigation' | 'report';
export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  actorRole: UserRole | 'system';
  category: AuditCategory;
  action: string;
  resource: string;
  severity: AuditSeverity;
  ipAddress: string;
  details: string;
}

export type CaseStatus = 'open' | 'in_progress' | 'escalated' | 'resolved_fraud' | 'resolved_legitimate';
export type CasePriority = 'critical' | 'high' | 'medium' | 'low';

export interface CaseNote {
  id: string;
  author: string;
  createdAt: string;
  content: string;
}

export interface InvestigationCase {
  id: string;
  title: string;
  transactionId: string;
  merchant: string;
  amount: number;
  riskScore: number;
  priority: CasePriority;
  status: CaseStatus;
  assignee: string;
  createdAt: string;
  updatedAt: string;
  summary: string;
  notes: CaseNote[];
}

export interface CreateCaseInput {
  title: string;
  transactionId: string;
  priority: CasePriority;
  assignee: string;
  summary: string;
}

export type ModelStage = 'production' | 'staging' | 'shadow' | 'archived';

export interface ModelRegistryItem {
  id: string;
  name: ClassifierName | 'Isolation Forest';
  version: string;
  stage: ModelStage;
  trafficPercent: number;
  inferenceMs: number;
  artifactSizeMb: number;
  lastDeployed: string;
  datasetVersion: string;
  owner: string;
  autoRollbackEnabled: boolean;
}

export interface SystemConfig {
  apiBaseUrl: string;
  apiRateLimitPerMin: number;
  webhookUrl: string;
  webhookEnabled: boolean;
  strictRbacEnforcement: boolean;
  sessionTimeoutMin: number;
  auditRetentionDays: number;
  autoBlockEnabled: boolean;
  realtimeScoringEnabled: boolean;
  maintenanceMode: boolean;
  defaultTransactionDisposition: TransactionStatus;
}
