import type {
  AppSettings,
  DailyPrayerOverrides,
  LocationConfig,
  PrayerKey,
  ScheduledPrayer,
} from '../types/prayer';
import {
  buildCivilDateKey,
  calculateScheduleForCivilDate,
  getCivilDateParts,
  PRAYER_ORDER,
  resolveLocationTimeZone,
  zonedCivilTimeToDate,
} from './prayerEngine';

export const ALADHAN_API_BASE = 'https://api.aladhan.com/v1/timings';
export const ALADHAN_KEMENAG_METHOD = 20;
export const MAX_SANITY_DRIFT_MINUTES = 30;
const ALADHAN_CACHE_KEY = 'shalatguard.aladhanCache.v1';
const CACHE_COORD_TOLERANCE = 0.005;
const REQUEST_TIMEOUT_MS = 5_000;

const ALADHAN_FIELD_MAP: Record<PrayerKey, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export function buildAladhanTimingsUrl(
  dateParts: { year: number; month: number; day: number },
  location: LocationConfig
): string {
  const dd = String(dateParts.day).padStart(2, '0');
  const mm = String(dateParts.month).padStart(2, '0');
  const yyyy = String(dateParts.year);
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    method: String(ALADHAN_KEMENAG_METHOD),
  });
  return `${ALADHAN_API_BASE}/${dd}-${mm}-${yyyy}?${params.toString()}`;
}

export function parseAladhanTimeString(
  raw: string
): { hours: number; minutes: number } | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return { hours, minutes };
}

export function validateAladhanTimings(
  rawTimings: Record<string, unknown>,
  localBaseSchedule: ScheduledPrayer[],
  dateParts: { year: number; month: number; day: number },
  timeZone?: string
): Record<PrayerKey, string> | null {
  const parsedTimings: Partial<Record<PrayerKey, string>> = {};
  const parsedTimestamps: number[] = [];

  for (const key of PRAYER_ORDER) {
    const fieldName = ALADHAN_FIELD_MAP[key];
    const rawValue = rawTimings[fieldName];
    if (typeof rawValue !== 'string') return null;

    const parsed = parseAladhanTimeString(rawValue);
    if (!parsed) return null;

    const apiDate = zonedCivilTimeToDate(
      dateParts.year,
      dateParts.month,
      dateParts.day,
      parsed.hours,
      parsed.minutes,
      timeZone
    );
    const localPrayer = localBaseSchedule.find((p) => p.key === key);
    if (!localPrayer) return null;

    // Sanity guard against corrupted or spoofed API values: must stay within ±30 min of astronomical local calculation
    const driftMinutes =
      Math.abs(apiDate.getTime() - localPrayer.time.getTime()) / 60_000;
    if (driftMinutes > MAX_SANITY_DRIFT_MINUTES) {
      return null;
    }

    parsedTimestamps.push(apiDate.getTime());
    parsedTimings[key] = `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}`;
  }

  for (let i = 1; i < parsedTimestamps.length; i++) {
    if (parsedTimestamps[i] <= parsedTimestamps[i - 1]) {
      return null;
    }
  }

  return parsedTimings as Record<PrayerKey, string>;
}

export function loadCachedAladhanOverrides(
  dateKey: string,
  location: LocationConfig
): DailyPrayerOverrides | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ALADHAN_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyPrayerOverrides;
    if (
      parsed.dateKey !== dateKey ||
      Math.abs(parsed.latitude - location.latitude) > CACHE_COORD_TOLERANCE ||
      Math.abs(parsed.longitude - location.longitude) > CACHE_COORD_TOLERANCE ||
      !parsed.timings
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedAladhanOverrides(
  overrides: DailyPrayerOverrides
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ALADHAN_CACHE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore storage restrictions
  }
}

export async function fetchAladhanKemenagTimings(
  now: Date,
  settings: AppSettings
): Promise<DailyPrayerOverrides | null> {
  if (settings.prayerSource === 'offline') {
    return null;
  }

  const { timeZone } = resolveLocationTimeZone(settings.location);
  const dateParts = getCivilDateParts(now, timeZone);
  const dateKey = buildCivilDateKey(
    dateParts.year,
    dateParts.month,
    dateParts.day
  );

  const cached = loadCachedAladhanOverrides(dateKey, settings.location);
  if (cached) {
    return cached;
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const url = buildAladhanTimingsUrl(dateParts, settings.location);
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      code?: number;
      data?: { timings?: Record<string, unknown> };
    };
    const rawTimings = payload?.data?.timings;
    if (!rawTimings || typeof rawTimings !== 'object') {
      return null;
    }

    // Compare against raw astronomical schedule (0 ihtiyat)
    const zeroIhtiyatSettings: AppSettings = {
      ...settings,
      prayerSource: 'offline',
      prayers: {
        fajr: { ...settings.prayers.fajr, ihtiyatMinutes: 0 },
        dhuhr: { ...settings.prayers.dhuhr, ihtiyatMinutes: 0 },
        asr: { ...settings.prayers.asr, ihtiyatMinutes: 0 },
        maghrib: { ...settings.prayers.maghrib, ihtiyatMinutes: 0 },
        isha: { ...settings.prayers.isha, ihtiyatMinutes: 0 },
      },
    };
    const localBaseSchedule = calculateScheduleForCivilDate(
      dateParts.year,
      dateParts.month,
      dateParts.day,
      zeroIhtiyatSettings
    );

    const validatedTimings = validateAladhanTimings(
      rawTimings,
      localBaseSchedule,
      dateParts,
      timeZone
    );
    if (!validatedTimings) {
      return null;
    }

    const overrides: DailyPrayerOverrides = {
      dateKey,
      latitude: settings.location.latitude,
      longitude: settings.location.longitude,
      source: 'aladhan-kemenag',
      fetchedAtMs: Date.now(),
      timings: validatedTimings,
    };
    saveCachedAladhanOverrides(overrides);
    return overrides;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
