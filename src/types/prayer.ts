export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type ThemeMode = 'system' | 'light' | 'dark';

export type PrayerSourceMode = 'hybrid' | 'offline';

export type PrayerScheduleSource = 'aladhan-kemenag' | 'offline-kemenag';

export interface DailyPrayerOverrides {
  dateKey: string;
  latitude: number;
  longitude: number;
  source: PrayerScheduleSource;
  fetchedAtMs: number;
  timings: Record<PrayerKey, string>;
}

export type DistractionCategory =
  | 'social_media'
  | 'entertainment'
  | 'gaming'
  | 'messaging'
  | 'custom';

export interface BlacklistRule {
  id: string;
  name: string;
  category: DistractionCategory;
  executables: string[];
  bundleIds: string[];
  enabled: boolean;
}

export type ProtectedCategory =
  | 'banking_finance'
  | 'browser_tls'
  | 'vpn_security'
  | 'os_critical';

export interface ProtectedAppGroup {
  id: string;
  label: string;
  category: ProtectedCategory;
  description: string;
  identifiers: string[];
}

export interface ProcessGuardSettings {
  enabled: boolean;
  dryRun: boolean;
  blacklist: BlacklistRule[];
  customWhitelist: string[];
}

export interface ProcessActionEntry {
  pid: number;
  name: string;
  executable: string | null;
  bundleId: string | null;
  reason: string;
  category: string;
  status: string;
}

export interface ProcessGuardReport {
  timestampMs: number;
  dryRun: boolean;
  scannedCount: number;
  closed: ProcessActionEntry[];
  protectedSkipped: ProcessActionEntry[];
  failed: ProcessActionEntry[];
}

export interface PrayerConfig {
  enabled: boolean;
  durationMinutes: number;
  ihtiyatMinutes: number;
}

export interface CityPreset {
  id: string;
  name: string;
  province: string;
  latitude: number;
  longitude: number;
}

export interface LocationConfig {
  cityId: string;
  cityName: string;
  latitude: number;
  longitude: number;
}

export interface AppSettings {
  location: LocationConfig;
  prayers: Record<PrayerKey, PrayerConfig>;
  theme: ThemeMode;
  prayerSource: PrayerSourceMode;
  processGuard: ProcessGuardSettings;
}

export interface ScheduledPrayer {
  key: PrayerKey;
  label: string;
  time: Date;
  lockTriggerTime: Date;
  lockEndTime: Date;
  enabled: boolean;
  durationMinutes: number;
  ihtiyatMinutes: number;
}

export interface LockSession {
  windowId: string;
  prayerKey: PrayerKey;
  prayerLabel: string;
  isTest: boolean;
  startedAtMs: number;
  endsAtMs: number;
  totalDurationMs: number;
  reminderText: string;
}
