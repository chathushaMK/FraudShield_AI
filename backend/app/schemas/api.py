"""Pydantic request and response schemas for FraudShield AI FastAPI routes."""
from __future__ import annotations

import math
from typing import Any, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

UserRole = Literal["admin", "analyst"]
UserAccountStatus = Literal["active", "suspended", "invited"]
TransactionStatus = Literal["legitimate", "suspicious", "fraudulent", "under_review"]
RiskLevel = Literal["low", "medium", "high", "critical"]
AnomalySeverity = Literal["low", "medium", "high", "critical"]
ClassifierName = Literal["Logistic Regression", "Random Forest", "XGBoost"]
ModelName = Literal["Logistic Regression", "Random Forest", "XGBoost", "Isolation Forest"]
Channel = Literal["Card Present", "Online", "Mobile Wallet", "ATM"]
PredictionLabel = Literal["fraud", "legitimate"]
AuditCategory = Literal[
    "auth",
    "user_management",
    "model_ops",
    "configuration",
    "investigation",
    "report",
]
AuditSeverity = Literal["info", "warning", "critical"]
CaseStatus = Literal[
    "open",
    "in_progress",
    "escalated",
    "resolved_fraud",
    "resolved_legitimate",
]
CasePriority = Literal["critical", "high", "medium", "low"]
ModelStage = Literal["production", "staging", "shadow", "archived"]


class AuthUserOut(BaseModel):
    id: str
    name: str
    email: str
    role: UserRole
    title: str
    department: str
    avatar_initials: str


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=1, max_length=128)


class LoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: AuthUserOut


class ManagedUserOut(BaseModel):
    id: str
    name: str
    email: str
    role: UserRole
    title: str
    department: str
    status: UserAccountStatus
    mfa_enabled: bool
    last_active: str
    created_at: str


class CreateUserRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=3, max_length=180)
    role: UserRole = "analyst"
    title: str = Field(..., min_length=2, max_length=120)
    department: str = Field(..., min_length=2, max_length=120)
    mfa_enabled: bool = Field(default=True, validation_alias=AliasChoices("mfa_enabled", "mfaEnabled"))
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


class UpdateUserRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    role: Optional[UserRole] = None
    status: Optional[UserAccountStatus] = None
    mfa_enabled: Optional[bool] = Field(default=None, validation_alias=AliasChoices("mfa_enabled", "mfaEnabled"))
    title: Optional[str] = Field(default=None, min_length=2, max_length=120)
    department: Optional[str] = Field(default=None, min_length=2, max_length=120)


class ModelPredictionOut(BaseModel):
    label: PredictionLabel
    probability: float
    model: ClassifierName
    threshold: float


class TransactionOut(BaseModel):
    id: str
    amount: float
    currency: Literal["USD"] = "USD"
    timestamp: str
    time: float
    features: list[float]
    risk_score: int
    risk_level: RiskLevel
    status: TransactionStatus
    prediction: ModelPredictionOut
    merchant: str
    merchant_category: str
    channel: Channel
    location: str
    card_last4: str
    anomaly_score: float


class PaginatedTransactionsOut(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int


class CreateTransactionRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    amount: float = Field(..., ge=0.0)
    time: float = Field(..., ge=0.0)
    features: list[float] = Field(..., min_length=28, max_length=28)
    merchant: str = Field(default="Online Merchant", min_length=1, max_length=160)
    merchant_category: str = Field(default="E-Commerce", validation_alias=AliasChoices("merchant_category", "merchantCategory"))
    channel: Channel = "Online"
    location: str = Field(default="New York, US", max_length=120)
    card_last4: str = Field(default="4242", min_length=4, max_length=4, validation_alias=AliasChoices("card_last4", "cardLast4"))
    model: Optional[str] = None
    threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)

    @field_validator("features")
    @classmethod
    def check_finite_features(cls, values: list[float]) -> list[float]:
        for idx, val in enumerate(values, start=1):
            if not math.isfinite(val):
                raise ValueError(f"Feature V{idx} must be finite.")
        return [float(v) for v in values]


class UpdateTransactionStatusRequest(BaseModel):
    status: TransactionStatus


class PredictFraudRequest(BaseModel):
    amount: float = Field(..., ge=0.0)
    time: float = Field(..., ge=0.0)
    features: list[float] = Field(..., min_length=28, max_length=28)
    model: Optional[str] = None
    threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class ShapContributionOut(BaseModel):
    feature: str
    value: float
    shap: float


class PredictFraudResponse(BaseModel):
    request_id: str
    probability: float
    label: PredictionLabel
    risk_score: int
    risk_level: RiskLevel
    recommended_status: TransactionStatus
    anomaly_score: float
    anomaly_severity: AnomalySeverity
    model: ClassifierName
    threshold: float
    top_factors: list[ShapContributionOut]
    latency_ms: float
    is_simulated: bool = False
    analyzed_at: str


class ShapExplanationOut(BaseModel):
    transaction_id: str
    model: ClassifierName
    base_value: float
    output_value: float
    probability: float
    contributions: list[ShapContributionOut]
    is_illustrative: bool = False


class PromoteModelRequest(BaseModel):
    model: ClassifierName


class UpdateModelStageRequest(BaseModel):
    stage: ModelStage


class RetrainModelRequest(BaseModel):
    model: ModelName


class RetrainModelResponse(BaseModel):
    job_id: str
    started_at: str


class ModelRegistryItemOut(BaseModel):
    id: str
    name: ModelName
    version: str
    stage: ModelStage
    traffic_percent: int
    inference_ms: float
    artifact_size_mb: float
    last_deployed: str
    dataset_version: str
    owner: str
    auto_rollback_enabled: bool


class SystemConfigPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    api_base_url: str = Field(..., validation_alias=AliasChoices("api_base_url", "apiBaseUrl"))
    api_rate_limit_per_min: int = Field(..., ge=10, le=100000, validation_alias=AliasChoices("api_rate_limit_per_min", "apiRateLimitPerMin"))
    webhook_url: str = Field(..., validation_alias=AliasChoices("webhook_url", "webhookUrl"))
    webhook_enabled: bool = Field(..., validation_alias=AliasChoices("webhook_enabled", "webhookEnabled"))
    strict_rbac_enforcement: bool = Field(..., validation_alias=AliasChoices("strict_rbac_enforcement", "strictRbacEnforcement"))
    session_timeout_min: int = Field(..., ge=5, le=1440, validation_alias=AliasChoices("session_timeout_min", "sessionTimeoutMin"))
    audit_retention_days: int = Field(..., ge=7, le=3650, validation_alias=AliasChoices("audit_retention_days", "auditRetentionDays"))
    auto_block_enabled: bool = Field(..., validation_alias=AliasChoices("auto_block_enabled", "autoBlockEnabled"))
    realtime_scoring_enabled: bool = Field(..., validation_alias=AliasChoices("realtime_scoring_enabled", "realtimeScoringEnabled"))
    maintenance_mode: bool = Field(..., validation_alias=AliasChoices("maintenance_mode", "maintenanceMode"))
    default_transaction_disposition: TransactionStatus = Field(
        ..., validation_alias=AliasChoices("default_transaction_disposition", "defaultTransactionDisposition")
    )


class AuditLogCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    actor_name: str = Field(..., validation_alias=AliasChoices("actor_name", "actorName"))
    actor_email: str = Field(..., validation_alias=AliasChoices("actor_email", "actorEmail"))
    actor_role: Literal["admin", "analyst", "system"] = Field(..., validation_alias=AliasChoices("actor_role", "actorRole"))
    category: AuditCategory
    action: str
    resource: str
    severity: AuditSeverity
    details: str


class AuditLogOut(BaseModel):
    id: str
    timestamp: str
    actor_name: str
    actor_email: str
    actor_role: Literal["admin", "analyst", "system"]
    category: AuditCategory
    action: str
    resource: str
    severity: AuditSeverity
    ip_address: str
    details: str


class CaseNoteOut(BaseModel):
    id: str
    author: str
    created_at: str
    content: str


class InvestigationCaseOut(BaseModel):
    id: str
    title: str
    transaction_id: str
    merchant: str
    amount: float
    risk_score: int
    priority: CasePriority
    status: CaseStatus
    assignee: str
    created_at: str
    updated_at: str
    summary: str
    notes: list[CaseNoteOut]


class CreateCaseRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    title: str = Field(..., min_length=3, max_length=200)
    transaction_id: str = Field(..., min_length=3, max_length=32, validation_alias=AliasChoices("transaction_id", "transactionId"))
    priority: CasePriority = "high"
    assignee: str = Field(..., min_length=2, max_length=120)
    summary: str = Field(..., min_length=3)


class UpdateCaseStatusRequest(BaseModel):
    status: CaseStatus


class AddCaseNoteRequest(BaseModel):
    author: str = Field(..., min_length=1, max_length=120)
    content: str = Field(..., min_length=1)


class NotificationOut(BaseModel):
    id: str
    type: Literal["fraud", "anomaly", "model", "system", "review"]
    title: str
    message: str
    created_at: str
    read: bool
    transaction_id: Optional[str] = None
    link: Optional[str] = None


class HealthOut(BaseModel):
    status: str
    database: str
    ml_engine: dict[str, Any]
