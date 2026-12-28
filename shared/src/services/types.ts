import type {
  AnomalyResponse,
  AppNotification,
  ClassifierName,
  DashboardSummary,
  FraudPredictionRequest,
  FraudPredictionResponse,
  ModelPerformanceResponse,
  Paginated,
  ReportQuery,
  ReportResponse,
  ShapExplanation,
  Transaction,
  TransactionQuery,
  TransactionStatus,
} from '@shared/types';
import type {
  AuditCategory,
  AuditLogEntry,
  AuditSeverity,
  CaseStatus,
  CreateCaseInput,
  CreateUserInput,
  InvestigationCase,
  LoginRequest,
  LoginResponse,
  ManagedUser,
  ModelRegistryItem,
  ModelStage,
  SystemConfig,
  UserRole,
} from '@shared/types/rbac';

/** Contract shared by the mock implementation and the real HTTP FastAPI client. */
export interface FraudShieldApi {
  // Authentication (RBAC)
  login(credentials: LoginRequest): Promise<LoginResponse>;
  logout(): Promise<void>;

  // Core Fraud & Analytics
  getDashboardSummary(): Promise<DashboardSummary>;
  getTransactions(query: TransactionQuery): Promise<Paginated<Transaction>>;
  getTransaction(id: string): Promise<Transaction>;
  updateTransactionStatus(id: string, status: TransactionStatus, actorEmail?: string): Promise<Transaction>;
  predictFraud(request: FraudPredictionRequest): Promise<FraudPredictionResponse>;
  getModelPerformance(): Promise<ModelPerformanceResponse>;
  setProductionModel(model: ClassifierName, actorEmail?: string): Promise<ModelPerformanceResponse>;
  getExplanation(transactionId: string): Promise<ShapExplanation>;
  getAnomalies(): Promise<AnomalyResponse>;
  getReports(query: ReportQuery): Promise<ReportResponse>;
  getNotifications(): Promise<AppNotification[]>;

  // Admin: User Management
  getUsers(): Promise<ManagedUser[]>;
  createUser(input: CreateUserInput): Promise<ManagedUser>;
  updateUser(id: string, patch: Partial<Pick<ManagedUser, 'role' | 'status' | 'mfaEnabled' | 'title' | 'department'>>): Promise<ManagedUser>;
  deleteUser(id: string): Promise<void>;

  // Admin: ML Model Registry & System Config
  getModelRegistry(): Promise<ModelRegistryItem[]>;
  updateModelStage(id: string, stage: ModelStage): Promise<ModelRegistryItem[]>;
  triggerModelRetrain(model: ClassifierName | 'Isolation Forest'): Promise<{ jobId: string; startedAt: string }>;
  getSystemConfig(): Promise<SystemConfig>;
  updateSystemConfig(config: SystemConfig): Promise<SystemConfig>;

  // Admin: Audit Logs
  getAuditLogs(): Promise<AuditLogEntry[]>;
  recordAuditEvent(entry: {
    actorName: string;
    actorEmail: string;
    actorRole: UserRole | 'system';
    category: AuditCategory;
    action: string;
    resource: string;
    severity: AuditSeverity;
    details: string;
  }): Promise<AuditLogEntry>;

  // Analyst: Investigation Cases
  getCases(): Promise<InvestigationCase[]>;
  createCase(input: CreateCaseInput): Promise<InvestigationCase>;
  updateCaseStatus(id: string, status: CaseStatus): Promise<InvestigationCase>;
  addCaseNote(id: string, author: string, content: string): Promise<InvestigationCase>;
}
