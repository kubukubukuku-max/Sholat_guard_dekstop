import type {
  AppSettings,
  PrayerKey,
  PrayerSourceMode,
  ThemeMode,
} from '../types/prayer';
import {
  clampDurationMinutes,
  clampIhtiyatMinutes,
  createDefaultSettings,
  PRAYER_ORDER,
} from './prayerEngine';
import { sanitizeProcessGuardSettings } from './processRegistry';

const SETTINGS_STORAGE_KEY = 'shalatguard.settings.v1';
const COOLDOWN_STORAGE_KEY = 'shalatguard.cooldownUntilMs.v1';

export function loadSettings(): AppSettings {
  const defaults = createDefaultSettings();
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const prayers = { ...defaults.prayers };

    if (parsed.prayers) {
      for (const key of PRAYER_ORDER as PrayerKey[]) {
        const saved = parsed.prayers[key];
        if (saved) {
          prayers[key] = {
            enabled:
              typeof saved.enabled === 'boolean'
                ? saved.enabled
                : defaults.prayers[key].enabled,
            durationMinutes: clampDurationMinutes(
              Number(saved.durationMinutes ?? defaults.prayers[key].durationMinutes)
            ),
            ihtiyatMinutes: clampIhtiyatMinutes(
              Number(saved.ihtiyatMinutes ?? defaults.prayers[key].ihtiyatMinutes)
            ),
          };
        }
      }
    }

    const theme: ThemeMode =
      parsed.theme === 'light' ||
      parsed.theme === 'dark' ||
      parsed.theme === 'system'
        ? parsed.theme
        : defaults.theme;

    const location =
      parsed.location &&
      typeof parsed.location.latitude === 'number' &&
      typeof parsed.location.longitude === 'number' &&
      Number.isFinite(parsed.location.latitude) &&
      Number.isFinite(parsed.location.longitude)
        ? {
            cityId:
              typeof parsed.location.cityId === 'string'
                ? parsed.location.cityId
                : 'custom',
            cityName:
              typeof parsed.location.cityName === 'string' &&
              parsed.location.cityName.trim()
                ? parsed.location.cityName
                : 'Koordinat Manual',
            latitude: parsed.location.latitude,
            longitude: parsed.location.longitude,
          }
        : defaults.location;

    const prayerSource: PrayerSourceMode =
      parsed.prayerSource === 'offline' || parsed.prayerSource === 'hybrid'
        ? parsed.prayerSource
        : defaults.prayerSource;

    const processGuard = sanitizeProcessGuardSettings(parsed.processGuard);

    return { location, prayers, theme, prayerSource, processGuard };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function loadCooldownUntilMs(): number | null {
  try {
    const raw = window.localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return null;
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= Date.now()) {
      window.localStorage.removeItem(COOLDOWN_STORAGE_KEY);
      return null;
    }
    return num;
  } catch {
    return null;
  }
}

export function saveCooldownUntilMs(timestampMs: number | null): void {
  try {
    if (timestampMs === null) {
      window.localStorage.removeItem(COOLDOWN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(COOLDOWN_STORAGE_KEY, String(timestampMs));
    }
  } catch {
    // Ignore storage errors
  }
}
