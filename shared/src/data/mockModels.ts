import type { ClassifierName, ModelPerformance, TrainingExperiment } from '@shared/types';

/* =========================================================================
 * ILLUSTRATIVE model evaluation metrics (demo values â€“ not real results).
 * Evaluation set modelled on a 20% hold-out split of a highly imbalanced
 * credit-card dataset (56,962 samples, 98 fraud cases).
 * Precision/recall/F1 are consistent with the confusion matrices below.
 * ========================================================================= */

const daysAgo = (days: number, hour = 9): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 14, 0, 0);
  return d.toISOString();
};

export const evaluationSet = { name: 'holdout-2026-q4 (stratified 20%)', samples: 56_962, fraudCases: 98 };

export const mockModels: ModelPerformance[] = [
  {
    name: 'Logistic Regression',
    version: 'lr-v1.4.2',
    description: 'Interpretable linear baseline with class-weight balancing and standardised inputs.',
    metrics: { precision: 0.836, recall: 0.622, f1: 0.713, rocAuc: 0.972, prAuc: 0.741 },
    confusionMatrix: { tn: 56_852, fp: 12, fn: 37, tp: 61 },
    trainingTimeSec: 14,
    inferenceMs: 0.4,
    lastTrained: daysAgo(6),
    hyperparameters: { C: 0.1, penalty: 'l2', solver: 'lbfgs', class_weight: 'balanced', max_iter: 1000 },
  },
  {
    name: 'Random Forest',
    version: 'rf-v2.1.0',
    description: 'Bagged ensemble of decision trees; robust to outliers and non-linear interactions.',
    metrics: { precision: 0.94, recall: 0.796, f1: 0.862, rocAuc: 0.963, prAuc: 0.851 },
    confusionMatrix: { tn: 56_859, fp: 5, fn: 20, tp: 78 },
    trainingTimeSec: 212,
    inferenceMs: 3.8,
    lastTrained: daysAgo(4),
    hyperparameters: { n_estimators: 400, max_depth: 18, min_samples_leaf: 2, max_features: 'sqrt', class_weight: 'balanced_subsample' },
  },
  {
    name: 'XGBoost',
    version: 'xgb-v3.0.1',
    description: 'Gradient-boosted trees with scale_pos_weight tuning; best precision/recall balance.',
    metrics: { precision: 0.932, recall: 0.837, f1: 0.882, rocAuc: 0.981, prAuc: 0.879 },
    confusionMatrix: { tn: 56_858, fp: 6, fn: 16, tp: 82 },
    trainingTimeSec: 96,
    inferenceMs: 1.6,
    lastTrained: daysAgo(2),
    hyperparameters: { n_estimators: 600, max_depth: 6, learning_rate: 0.05, subsample: 0.8, scale_pos_weight: 25 },
  },
];

export const defaultProductionModel: ClassifierName = 'XGBoost';

export const mockExperiments: TrainingExperiment[] = [
  { id: 'EXP-1048', model: 'XGBoost', startedAt: daysAgo(2, 2), durationMin: 18, datasetVersion: 'tx-2026.12', sampling: 'scale_pos_weight=25', f1: 0.882, rocAuc: 0.981, prAuc: 0.879, status: 'deployed', notes: 'Promoted after shadow evaluation' },
  { id: 'EXP-1047', model: 'XGBoost', startedAt: daysAgo(3, 3), durationMin: 21, datasetVersion: 'tx-2026.12', sampling: 'SMOTE 0.1', f1: 0.861, rocAuc: 0.978, prAuc: 0.864, status: 'archived', notes: 'Higher recall, more false positives' },
  { id: 'EXP-1046', model: 'Random Forest', startedAt: daysAgo(4, 1), durationMin: 34, datasetVersion: 'tx-2026.12', sampling: 'balanced_subsample', f1: 0.862, rocAuc: 0.963, prAuc: 0.851, status: 'candidate', notes: 'Challenger model' },
  { id: 'EXP-1045', model: 'Logistic Regression', startedAt: daysAgo(6, 4), durationMin: 3, datasetVersion: 'tx-2026.12', sampling: 'class_weight=balanced', f1: 0.713, rocAuc: 0.972, prAuc: 0.741, status: 'candidate', notes: 'Interpretable baseline' },
  { id: 'EXP-1044', model: 'XGBoost', startedAt: daysAgo(9, 2), durationMin: 25, datasetVersion: 'tx-2026.11', sampling: 'scale_pos_weight=50', f1: null, rocAuc: null, prAuc: null, status: 'failed', notes: 'OOM on feature cross step' },
  { id: 'EXP-1043', model: 'Random Forest', startedAt: daysAgo(12, 5), durationMin: 41, datasetVersion: 'tx-2026.11', sampling: 'undersample 1:20', f1: 0.834, rocAuc: 0.955, prAuc: 0.822, status: 'archived', notes: 'Superseded by EXP-1046' },
  { id: 'EXP-1042', model: 'XGBoost', startedAt: daysAgo(16, 1), durationMin: 19, datasetVersion: 'tx-2026.11', sampling: 'scale_pos_weight=25', f1: 0.871, rocAuc: 0.979, prAuc: 0.868, status: 'archived', notes: 'Previous production model' },
  { id: 'EXP-1041', model: 'Logistic Regression', startedAt: daysAgo(21, 3), durationMin: 2, datasetVersion: 'tx-2026.10', sampling: 'none', f1: 0.684, rocAuc: 0.968, prAuc: 0.712, status: 'archived', notes: 'Baseline without re-weighting' },
];
