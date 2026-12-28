import { apiClient } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { FraudShieldApi } from './types';
import type {
  AnomalyResponse,
  AppNotification,
  DashboardSummary,
  FraudPredictionResponse,
  ModelPerformanceResponse,
  Paginated,
  ReportResponse,
  ShapExplanation,
  Transaction,
} from '@shared/types';
import type {
  AuditLogEntry,
  InvestigationCase,
  LoginResponse,
  ManagedUser,
  ModelRegistryItem,
  SystemConfig,
} from '@shared/types/rbac';

/**
 * Real HTTP implementation targeting the FastAPI RBAC backend.
 * Enabled by setting VITE_USE_MOCK_API=false.
 */
export const httpApi: FraudShieldApi = {
  async login(credentials) {
    const { data } = await apiClient.post<LoginResponse>(ENDPOINTS.login, credentials);
    return data;
  },

  async logout() {
    await apiClient.post(ENDPOINTS.logout);
  },

  async getDashboardSummary() {
    const { data } = await apiClient.get<DashboardSummary>(ENDPOINTS.dashboardSummary);
    return data;
  },

  async getTransactions(query) {
    const params = Object.fromEntries(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== '' && v !== 'all'),
    );
    const { data } = await apiClient.get<Paginated<Transaction>>(ENDPOINTS.transactions, { params });
    return data;
  },

  async getTransaction(id) {
    const { data } = await apiClient.get<Transaction>(ENDPOINTS.transaction(id));
    return data;
  },

  async updateTransactionStatus(id, status) {
    const { data } = await apiClient.patch<Transaction>(ENDPOINTS.transactionStatus(id), { status });
    return data;
  },

  async predictFraud(request) {
    const { data } = await apiClient.post<FraudPredictionResponse>(ENDPOINTS.predictFraud, request);
    return data;
  },

  async getModelPerformance() {
    const { data } = await apiClient.get<ModelPerformanceResponse>(ENDPOINTS.modelPerformance);
    return data;
  },

  async setProductionModel(model) {
    const { data } = await apiClient.put<ModelPerformanceResponse>(ENDPOINTS.promoteModel, { model });
    return data;
  },

  async getExplanation(transactionId) {
    const { data } = await apiClient.get<ShapExplanation>(ENDPOINTS.explainability(transactionId));
    return data;
  },

  async getAnomalies() {
    const { data } = await apiClient.get<AnomalyResponse>(ENDPOINTS.anomalies);
    return data;
  },

  async getReports(query) {
    const { data } = await apiClient.get<ReportResponse>(ENDPOINTS.reports, { params: query });
    return data;
  },

  async getNotifications() {
    const { data } = await apiClient.get<AppNotification[]>(ENDPOINTS.notifications);
    return data;
  },

  async getUsers() {
    const { data } = await apiClient.get<ManagedUser[]>(ENDPOINTS.adminUsers);
    return data;
  },

  async createUser(input) {
    const { data } = await apiClient.post<ManagedUser>(ENDPOINTS.adminUsers, input);
    return data;
  },

  async updateUser(id, patch) {
    const { data } = await apiClient.patch<ManagedUser>(ENDPOINTS.adminUser(id), patch);
    return data;
  },

  async deleteUser(id) {
    await apiClient.delete(ENDPOINTS.adminUser(id));
  },

  async getModelRegistry() {
    const { data } = await apiClient.get<ModelRegistryItem[]>(ENDPOINTS.adminModels);
    return data;
  },

  async updateModelStage(id, stage) {
    const { data } = await apiClient.patch<ModelRegistryItem[]>(`${ENDPOINTS.adminModels}/${encodeURIComponent(id)}`, { stage });
    return data;
  },

  async triggerModelRetrain(model) {
    const { data } = await apiClient.post<{ jobId: string; startedAt: string }>(ENDPOINTS.adminRetrainModel, { model });
    return data;
  },

  async getSystemConfig() {
    const { data } = await apiClient.get<SystemConfig>(ENDPOINTS.adminSystemConfig);
    return data;
  },

  async updateSystemConfig(config) {
    const { data } = await apiClient.put<SystemConfig>(ENDPOINTS.adminSystemConfig, config);
    return data;
  },

  async getAuditLogs() {
    const { data } = await apiClient.get<AuditLogEntry[]>(ENDPOINTS.adminAuditLogs);
    return data;
  },

  async recordAuditEvent(entry) {
    const { data } = await apiClient.post<AuditLogEntry>(ENDPOINTS.adminAuditLogs, entry);
    return data;
  },

  async getCases() {
    const { data } = await apiClient.get<InvestigationCase[]>(ENDPOINTS.analystCases);
    return data;
  },

  async createCase(input) {
    const { data } = await apiClient.post<InvestigationCase>(ENDPOINTS.analystCases, input);
    return data;
  },

  async updateCaseStatus(id, status) {
    const { data } = await apiClient.patch<InvestigationCase>(ENDPOINTS.analystCase(id), { status });
    return data;
  },

  async addCaseNote(id, author, content) {
    const { data } = await apiClient.post<InvestigationCase>(ENDPOINTS.analystCaseNotes(id), { author, content });
    return data;
  },
};
