import type { ClassifierName } from './index';

export interface ProfileSettings {
  fullName: string;
  email: string;
  role: string;
  phone: string;
  timezone: string;
}

export interface NotificationSettings {
  emailAlerts: boolean;
  smsAlerts: boolean;
  pushAlerts: boolean;
  criticalOnly: boolean;
  dailyDigest: boolean;
  weeklyReport: boolean;
  digestTime: string;
}

export interface ThresholdSettings {
  /** Risk score (0-100) boundaries */
  medium: number;
  high: number;
  critical: number;
  /** Fraud probability (%) above which a prediction is labelled fraud */
  decision: number;
  /** Risk score above which transactions are auto-blocked */
  autoBlock: number;
}

export interface ModelSettings {
  activeModel: ClassifierName;
  anomalyContamination: number;
  autoRetrain: boolean;
  retrainFrequency: 'daily' | 'weekly' | 'monthly';
  enableShap: boolean;
  shadowMode: boolean;
}

export type TableDensity = 'comfortable' | 'compact';

export interface PreferenceSettings {
  pageSize: number;
  density: TableDensity;
  landingPage: string;
}

export interface AppSettings {
  profile: ProfileSettings;
  notifications: NotificationSettings;
  thresholds: ThresholdSettings;
  model: ModelSettings;
  preferences: PreferenceSettings;
}
