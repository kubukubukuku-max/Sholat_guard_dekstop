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
