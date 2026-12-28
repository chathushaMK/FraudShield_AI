import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { AppSettings } from '@shared/types/settings';
import { useLocalStorage } from '@shared/hooks/useLocalStorage';

export const DEFAULT_SETTINGS: AppSettings = {
  profile: {
    fullName: 'Admin',
    email: 'admin@fraudshield.ai',
    role: 'Security Analyst',
    phone: '+1 (555) 014-2290',
    timezone: 'UTC',
  },
  notifications: {
    emailAlerts: true,
    smsAlerts: false,
    pushAlerts: true,
    criticalOnly: false,
    dailyDigest: true,
    weeklyReport: true,
    digestTime: '08:00',
  },
  thresholds: { medium: 30, high: 60, critical: 85, decision: 50, autoBlock: 95 },
  model: {
    activeModel: 'XGBoost',
    anomalyContamination: 0.42,
    autoRetrain: true,
    retrainFrequency: 'weekly',
    enableShap: true,
    shadowMode: false,
  },
  preferences: { pageSize: 10, density: 'comfortable', landingPage: '/dashboard' },
};

interface SettingsContextValue {
  settings: AppSettings;
  updateSection: <K extends keyof AppSettings>(section: K, values: AppSettings[K]) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useLocalStorage<AppSettings>('fraudshield.settings', DEFAULT_SETTINGS);

  // Merge with defaults so newly added keys survive older persisted payloads.
  const settings = useMemo<AppSettings>(
    () => ({
      profile: { ...DEFAULT_SETTINGS.profile, ...stored.profile },
      notifications: { ...DEFAULT_SETTINGS.notifications, ...stored.notifications },
      thresholds: { ...DEFAULT_SETTINGS.thresholds, ...stored.thresholds },
      model: { ...DEFAULT_SETTINGS.model, ...stored.model },
      preferences: { ...DEFAULT_SETTINGS.preferences, ...stored.preferences },
    }),
    [stored],
  );

  const updateSection = useCallback(
    <K extends keyof AppSettings>(section: K, values: AppSettings[K]) => {
      setStored((prev) => ({ ...prev, [section]: values }));
    },
    [setStored],
  );

  const resetSettings = useCallback(() => setStored(DEFAULT_SETTINGS), [setStored]);

  const value = useMemo(() => ({ settings, updateSection, resetSettings }), [settings, updateSection, resetSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
