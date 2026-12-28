import type { FraudShieldApi } from './types';
import { ApiError } from './apiClient';
import type { ClassifierName, ModelPerformanceResponse, Transaction, TransactionQuery, TrainingExperiment } from '@shared/types';
import type {
  AuditCategory,
  AuditLogEntry,
  AuditSeverity,
  AuthUser,
  InvestigationCase,
  ManagedUser,
  ModelRegistryItem,
  SystemConfig,
  UserRole,
} from '@shared/types/rbac';
import { mockTransactions } from '@shared/data/mockTransactions';
import { buildDashboardSummary, mockDailyStats } from '@shared/data/mockDashboard';
import { defaultProductionModel, evaluationSet, mockExperiments, mockModels } from '@shared/data/mockModels';
import { buildAnomalyResponse } from '@shared/data/mockAnomalies';
import { mockNotifications } from '@shared/data/mockNotifications';
import { mockUsers } from '@shared/data/mockUsers';
import { mockAuditLogs } from '@shared/data/mockAuditLogs';
import { mockCases } from '@shared/data/mockCases';
import { defaultSystemConfig, mockModelRegistry } from '@shared/data/mockAdminOps';
import { aggregateMonthly, aggregateWeekly, summarizeDaily } from '@shared/utils/aggregations';
import { scoreTransaction, topContributions } from '@shared/utils/simulation';
import { round } from '@shared/utils/random';

/* =========================================================================
 * In-browser mock implementation of the FraudShield API (with RBAC demo auth).
 *
 * SECURITY NOTE: The demo accounts below exist strictly for frontend
 * demonstration. Never store or validate plaintext credentials on the
 * client in production â€” replace with FastAPI OAuth2 / JWT + bcrypt/argon2.
 * ========================================================================= */

interface DemoCredential {
  email: string;
  password: string;
  user: AuthUser;
}

export const DEMO_ACCOUNTS: readonly DemoCredential[] = [
  {
    email: 'admin@fraudshield.ai',
    password: 'Admin123!',
    user: {
      id: 'USR-1001',
      name: 'Elena Vance',
      email: 'admin@fraudshield.ai',
      role: 'admin',
      title: 'Platform Security Admin',
      department: 'Risk Engineering',
      avatarInitials: 'EV',
    },
  },
  {
    email: 'analyst@fraudshield.ai',
    password: 'Analyst123!',
    user: {
      id: 'USR-1002',
      name: 'Marcus Chen',
      email: 'analyst@fraudshield.ai',
      role: 'analyst',
      title: 'Senior Fraud Analyst',
      department: 'Fraud Operations',
      avatarInitials: 'MC',
    },
  },
] as const;

const delay = (min = 140, max = 340) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, Math.round(min + Math.random() * (max - min))));

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

let transactionStore: Transaction[] = clone(mockTransactions);
let productionModel: ClassifierName = defaultProductionModel;
let experimentsStore: TrainingExperiment[] = clone(mockExperiments);
let userStore: ManagedUser[] = clone(mockUsers);
let auditStore: AuditLogEntry[] = clone(mockAuditLogs);
let caseStore: InvestigationCase[] = clone(mockCases);
let registryStore: ModelRegistryItem[] = clone(mockModelRegistry);
let systemConfigStore: SystemConfig = clone(defaultSystemConfig);

let auditSeq = 9013;
let userSeq = 1008;
let caseSeq = 109;
let expSeq = 1049;

function appendAudit(entry: {
  actorName: string;
  actorEmail: string;
  actorRole: UserRole | 'system';
  category: AuditCategory;
  action: string;
  resource: string;
  severity: AuditSeverity;
  details: string;
}): AuditLogEntry {
  const item: AuditLogEntry = {
    id: `AUD-${auditSeq++}`,
    timestamp: new Date().toISOString(),
    ipAddress: entry.actorRole === 'admin' ? '10.24.2.19' : entry.actorRole === 'analyst' ? '10.24.8.142' : '127.0.0.1',
    ...entry,
  };
  auditStore = [item, ...auditStore];
  return item;
}

const STATUS_ORDER: Record<Transaction['status'], number> = {
  legitimate: 0,
  under_review: 1,
  suspicious: 2,
  fraudulent: 3,
};

function queryTransactions(query: TransactionQuery) {
  const search = query.search?.trim().toLowerCase();
  let rows = transactionStore.filter((t) => {
    if (search && !t.id.toLowerCase().includes(search) && !t.merchant.toLowerCase().includes(search)) return false;
    if (query.status && query.status !== 'all' && t.status !== query.status) return false;
    if (query.riskLevel && query.riskLevel !== 'all' && t.riskLevel !== query.riskLevel) return false;
    if (query.minAmount !== undefined && t.amount < query.minAmount) return false;
    if (query.maxAmount !== undefined && t.amount > query.maxAmount) return false;
    return true;
  });

  const { sortBy = 'timestamp', sortDir = 'desc' } = query;
  const dir = sortDir === 'asc' ? 1 : -1;
  rows = [...rows].sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case 'amount':
        cmp = a.amount - b.amount;
        break;
      case 'riskScore':
        cmp = a.riskScore - b.riskScore;
        break;
      case 'status':
        cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        break;
      case 'id':
        cmp = a.id.localeCompare(b.id);
        break;
      default:
        cmp = a.timestamp.localeCompare(b.timestamp);
    }
    return cmp * dir;
  });

  const pageSize = Math.max(1, query.pageSize ?? 10);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
    page,
    pageSize,
  };
}

function modelPerformanceResponse(): ModelPerformanceResponse {
  return clone({
    models: mockModels,
    productionModel,
    experiments: experimentsStore,
    evaluationSet,
  });
}

function findTransactionOrThrow(id: string): Transaction {
  const txn = transactionStore.find((t) => t.id.toLowerCase() === id.toLowerCase());
  if (!txn) throw new ApiError(`Transaction ${id} was not found.`, 404);
  return txn;
}

export const mockApi: FraudShieldApi = {
  async login(credentials) {
    await delay(250, 450);
    const normalizedEmail = credentials.email.trim().toLowerCase();
    const match = DEMO_ACCOUNTS.find((acc) => acc.email.toLowerCase() === normalizedEmail && acc.password === credentials.password);
    if (!match) {
      appendAudit({
        actorName: 'Unknown',
        actorEmail: normalizedEmail || 'empty',
        actorRole: 'system',
        category: 'auth',
        action: 'Failed login attempt',
        resource: 'auth/login',
        severity: 'warning',
        details: `Invalid demo credentials submitted for ${normalizedEmail || 'blank email'}.`,
      });
      throw new ApiError('Invalid email or password. Use one of the demo accounts listed below.', 401);
    }

    appendAudit({
      actorName: match.user.name,
      actorEmail: match.user.email,
      actorRole: match.user.role,
      category: 'auth',
      action: `Signed in to ${match.user.role === 'admin' ? 'Admin Console' : 'Analyst Workspace'}`,
      resource: `session/${match.user.role}`,
      severity: 'info',
      details: 'Demo session issued by frontend mock auth service.',
    });

    return {
      accessToken: `demo-jwt-${match.user.role}-${Date.now()}`,
      tokenType: 'bearer',
      user: clone(match.user),
    };
  },

  async logout() {
    await delay(80, 140);
  },

  async getDashboardSummary() {
    await delay();
    return clone(buildDashboardSummary(mockDailyStats));
  },

  async getTransactions(query) {
    await delay(100, 240);
    return clone(queryTransactions(query));
  },

  async getTransaction(id) {
    await delay(80, 180);
    return clone(findTransactionOrThrow(id));
  },

  async updateTransactionStatus(id, status, actorEmail) {
    await delay(180, 350);
    const txn = findTransactionOrThrow(id);
    const updated: Transaction = { ...txn, status };
    transactionStore = transactionStore.map((t) => (t.id === txn.id ? updated : t));
    appendAudit({
      actorName: actorEmail === 'admin@fraudshield.ai' ? 'Elena Vance' : 'Marcus Chen',
      actorEmail: actorEmail ?? 'analyst@fraudshield.ai',
      actorRole: actorEmail === 'admin@fraudshield.ai' ? 'admin' : 'analyst',
      category: 'investigation',
      action: `Updated transaction status to ${status.replace('_', ' ')}`,
      resource: txn.id,
      severity: status === 'fraudulent' ? 'warning' : 'info',
      details: `Disposition changed from ${txn.status.replace('_', ' ')} to ${status.replace('_', ' ')}.`,
    });
    return clone(updated);
  },

  async predictFraud(request) {
    const started = performance.now();
    await delay(380, 760);
    const threshold = request.threshold ?? 0.5;
    const result = scoreTransaction(request.features, request.amount, request.time, request.model);
    return {
      requestId: `SIM-${Date.now().toString(36).toUpperCase()}`,
      probability: round(result.probability, 4),
      label: result.probability >= threshold ? 'fraud' : 'legitimate',
      riskScore: Math.round(result.probability * 100),
      model: request.model,
      threshold,
      topFactors: topContributions(result.contributions, 6),
      latencyMs: Math.round(performance.now() - started),
      isSimulated: true,
      analyzedAt: new Date().toISOString(),
    };
  },

  async getModelPerformance() {
    await delay();
    return modelPerformanceResponse();
  },

  async setProductionModel(model, actorEmail) {
    await delay(260, 480);
    productionModel = model;
    registryStore = registryStore.map((item) => {
      if (item.name === 'Isolation Forest') return item;
      if (item.name === model) return { ...item, stage: 'production', trafficPercent: 100, lastDeployed: new Date().toISOString() };
      return item.stage === 'production' ? { ...item, stage: 'shadow', trafficPercent: 0 } : item;
    });
    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: actorEmail ?? 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'model_ops',
      action: `Promoted ${model} to Production`,
      resource: `model/${model.toLowerCase().replace(/\s+/g, '-')}`,
      severity: 'critical',
      details: `Switched primary classifier routing to ${model} (100% traffic, demo state).`,
    });
    return modelPerformanceResponse();
  },

  async getExplanation(transactionId) {
    await delay(200, 420);
    const txn = findTransactionOrThrow(transactionId);
    const model = txn.prediction.model;
    const result = scoreTransaction(txn.features, txn.amount, txn.time, model);
    return {
      transactionId: txn.id,
      model,
      baseValue: result.baseValue,
      outputValue: result.outputValue,
      probability: round(result.probability, 4),
      contributions: result.contributions,
      isIllustrative: true,
    };
  },

  async getAnomalies() {
    await delay();
    return clone(buildAnomalyResponse(transactionStore));
  },

  async getReports(query) {
    await delay(200, 420);
    const daily = mockDailyStats.filter((d) => d.date >= query.from && d.date <= query.to);
    return clone({
      range: query,
      daily,
      weekly: aggregateWeekly(daily),
      monthly: aggregateMonthly(daily),
      totals: summarizeDaily(daily),
      modelSummary: mockModels.map((m) => ({
        name: m.name,
        precision: m.metrics.precision,
        recall: m.metrics.recall,
        f1: m.metrics.f1,
        rocAuc: m.metrics.rocAuc,
        isProduction: m.name === productionModel,
      })),
    });
  },

  async getNotifications() {
    await delay(100, 220);
    return clone(mockNotifications);
  },

  // --- Admin: User Management ---
  async getUsers() {
    await delay();
    return clone(userStore);
  },

  async createUser(input) {
    await delay(200, 380);
    const email = input.email.trim().toLowerCase();
    if (userStore.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError(`A user with email ${email} already exists.`, 409);
    }
    const created: ManagedUser = {
      id: `USR-${userSeq++}`,
      name: input.name.trim(),
      email,
      role: input.role,
      title: input.title.trim(),
      department: input.department.trim(),
      status: 'active',
      mfaEnabled: input.mfaEnabled,
      lastActive: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    userStore = [created, ...userStore];
    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'user_management',
      action: `Created ${created.role} account`,
      resource: `${created.id} (${created.email})`,
      severity: 'info',
      details: `Provisioned ${created.name} as ${created.role.toUpperCase()} in ${created.department}.`,
    });
    return clone(created);
  },

  async updateUser(id, patch) {
    await delay(180, 320);
    const existing = userStore.find((u) => u.id === id);
    if (!existing) throw new ApiError(`User ${id} not found.`, 404);
    const updated: ManagedUser = { ...existing, ...patch };
    userStore = userStore.map((u) => (u.id === id ? updated : u));
    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'user_management',
      action: `Updated user ${updated.email}`,
      resource: updated.id,
      severity: patch.status === 'suspended' || patch.role ? 'warning' : 'info',
      details: `Updated fields: ${Object.entries(patch)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(', ')}.`,
    });
    return clone(updated);
  },

  async deleteUser(id) {
    await delay(180, 320);
    const existing = userStore.find((u) => u.id === id);
    if (!existing) throw new ApiError(`User ${id} not found.`, 404);
    userStore = userStore.filter((u) => u.id !== id);
    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'user_management',
      action: `Removed user account`,
      resource: `${existing.id} (${existing.email})`,
      severity: 'critical',
      details: `Revoked all access and removed ${existing.name} from RBAC directory.`,
    });
  },

  // --- Admin: Model Registry & System Config ---
  async getModelRegistry() {
    await delay();
    return clone(registryStore);
  },

  async updateModelStage(id, stage) {
    await delay(220, 420);
    const target = registryStore.find((m) => m.id === id);
    if (!target) throw new ApiError(`Model ${id} not found.`, 404);

    if (stage === 'production' && target.name !== 'Isolation Forest') {
      productionModel = target.name;
      registryStore = registryStore.map((item) => {
        if (item.name === 'Isolation Forest') return item;
        if (item.id === id) return { ...item, stage: 'production', trafficPercent: 100, lastDeployed: new Date().toISOString() };
        return item.stage === 'production' ? { ...item, stage: 'shadow', trafficPercent: 0 } : item;
      });
    } else {
      registryStore = registryStore.map((item) =>
        item.id === id
          ? { ...item, stage, trafficPercent: stage === 'production' ? 100 : 0, lastDeployed: new Date().toISOString() }
          : item,
      );
    }

    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'model_ops',
      action: `Moved ${target.name} (${target.version}) to ${stage}`,
      resource: target.id,
      severity: stage === 'production' ? 'critical' : 'warning',
      details: `Updated model lifecycle stage to ${stage}.`,
    });
    return clone(registryStore);
  },

  async triggerModelRetrain(model) {
    await delay(300, 600);
    const jobId = `EXP-${expSeq++}`;
    const startedAt = new Date().toISOString();
    if (model !== 'Isolation Forest') {
      const baseline = mockModels.find((m) => m.name === model);
      experimentsStore = [
        {
          id: jobId,
          model,
          startedAt,
          durationMin: 12,
          datasetVersion: 'tx-2026.12-latest',
          sampling: 'automated-retrain',
          f1: baseline ? round(Math.min(0.99, baseline.metrics.f1 + 0.004), 3) : 0.85,
          rocAuc: baseline ? round(Math.min(0.999, baseline.metrics.rocAuc + 0.002), 3) : 0.97,
          prAuc: baseline ? round(Math.min(0.99, baseline.metrics.prAuc + 0.003), 3) : 0.86,
          status: 'candidate',
          notes: 'Triggered manually from Admin ML Model Management (demo run)',
        },
        ...experimentsStore,
      ];
    }
    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'model_ops',
      action: `Triggered retraining pipeline for ${model}`,
      resource: jobId,
      severity: 'info',
      details: `Queued offline retraining job ${jobId} on dataset tx-2026.12-latest (simulated).`,
    });
    return { jobId, startedAt };
  },

  async getSystemConfig() {
    await delay(120, 240);
    return clone(systemConfigStore);
  },

  async updateSystemConfig(config) {
    await delay(200, 380);
    systemConfigStore = clone(config);
    appendAudit({
      actorName: 'Elena Vance',
      actorEmail: 'admin@fraudshield.ai',
      actorRole: 'admin',
      category: 'configuration',
      action: 'Updated System Configuration',
      resource: 'system/config',
      severity: config.maintenanceMode ? 'critical' : 'warning',
      details: `Rate limit=${config.apiRateLimitPerMin}/min, RBAC=${config.strictRbacEnforcement}, Auto-block=${config.autoBlockEnabled}.`,
    });
    return clone(systemConfigStore);
  },

  // --- Admin: Audit Logs ---
  async getAuditLogs() {
    await delay(120, 240);
    return clone(auditStore);
  },

  async recordAuditEvent(entry) {
    await delay(40, 80);
    return clone(appendAudit(entry));
  },

  // --- Analyst: Investigation Cases ---
  async getCases() {
    await delay(140, 280);
    return clone(caseStore);
  },

  async createCase(input) {
    await delay(200, 380);
    const txn = transactionStore.find((t) => t.id.toLowerCase() === input.transactionId.trim().toLowerCase());
    if (!txn) throw new ApiError(`Transaction ${input.transactionId} not found.`, 404);
    const nowIso = new Date().toISOString();
    const created: InvestigationCase = {
      id: `CASE-2026-${caseSeq++}`,
      title: input.title.trim(),
      transactionId: txn.id,
      merchant: txn.merchant,
      amount: txn.amount,
      riskScore: txn.riskScore,
      priority: input.priority,
      status: 'open',
      assignee: input.assignee,
      createdAt: nowIso,
      updatedAt: nowIso,
      summary: input.summary.trim(),
      notes: [
        {
          id: `NOTE-${Date.now()}`,
          author: input.assignee,
          createdAt: nowIso,
          content: `Case opened for ${txn.id} ($${txn.amount.toFixed(2)} at ${txn.merchant}).`,
        },
      ],
    };
    caseStore = [created, ...caseStore];
    appendAudit({
      actorName: input.assignee,
      actorEmail: 'analyst@fraudshield.ai',
      actorRole: 'analyst',
      category: 'investigation',
      action: `Opened investigation case ${created.id}`,
      resource: txn.id,
      severity: created.priority === 'critical' ? 'warning' : 'info',
      details: created.title,
    });
    return clone(created);
  },

  async updateCaseStatus(id, status) {
    await delay(160, 300);
    const existing = caseStore.find((c) => c.id === id);
    if (!existing) throw new ApiError(`Case ${id} not found.`, 404);
    const updated: InvestigationCase = { ...existing, status, updatedAt: new Date().toISOString() };
    caseStore = caseStore.map((c) => (c.id === id ? updated : c));
    appendAudit({
      actorName: existing.assignee,
      actorEmail: 'analyst@fraudshield.ai',
      actorRole: 'analyst',
      category: 'investigation',
      action: `Changed case ${id} status to ${status.replace('_', ' ')}`,
      resource: existing.transactionId,
      severity: status === 'escalated' || status === 'resolved_fraud' ? 'warning' : 'info',
      details: existing.title,
    });
    return clone(updated);
  },

  async addCaseNote(id, author, content) {
    await delay(140, 260);
    const existing = caseStore.find((c) => c.id === id);
    if (!existing) throw new ApiError(`Case ${id} not found.`, 404);
    const nowIso = new Date().toISOString();
    const updated: InvestigationCase = {
      ...existing,
      updatedAt: nowIso,
      notes: [{ id: `NOTE-${Date.now()}`, author, createdAt: nowIso, content: content.trim() }, ...existing.notes],
    };
    caseStore = caseStore.map((c) => (c.id === id ? updated : c));
    return clone(updated);
  },
};
