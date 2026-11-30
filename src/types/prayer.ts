export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type ThemeMode = 'system' | 'light' | 'dark';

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
