import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import type {
  AppSettings,
  DailyPrayerOverrides,
  LocationConfig,
  PrayerKey,
  ScheduledPrayer,
} from '../types/prayer';

export const PRAYER_ORDER: PrayerKey[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];

export const PRAYER_LABELS: Record<PrayerKey, string> = {
  fajr: 'Subuh',
  dhuhr: 'Zuhur',
  asr: 'Asar',
  maghrib: 'Maghrib',
  isha: 'Isya',
};

export const PRAYER_REMINDERS: Record<PrayerKey, string> = {
  fajr: 'Awali hari dengan ketenangan. Tunaikan shalat Subuh sebelum kembali beraktivitas.',
  dhuhr: 'Rehat sejenak dari pekerjaan layar. Tunaikan shalat Zuhur dengan khusyuk.',
  asr: 'Jeda sejenak di sore hari. Mari tunaikan shalat Asar tepat pada waktunya.',
  maghrib: 'Senja telah tiba. Hentikan aktivitas layar dan tunaikan shalat Maghrib.',
  isha: 'Tutup aktivitas malam dengan tenang. Tunaikan shalat Isya terlebih dahulu.',
};

export const PRE_LOCK_LEAD_MS = 60_000; // 1 minute before prayer time
export const EMERGENCY_MIN_CHARS = 40;
export const EMERGENCY_WAIT_SECONDS = 15;
export const EMERGENCY_COOLDOWN_MS = 5 * 60_000; // 5 minutes grace period

export function createDefaultSettings(): AppSettings {
  return {
    location: {
      cityId: 'pasar-minggu',
      cityName: 'Pasar Minggu, Jakarta Selatan',
      latitude: -6.2846,
      longitude: 106.8414,
    },
    prayers: {
      fajr: { enabled: true, durationMinutes: 15, ihtiyatMinutes: 2 },
      dhuhr: { enabled: true, durationMinutes: 15, ihtiyatMinutes: 2 },
      asr: { enabled: true, durationMinutes: 15, ihtiyatMinutes: 2 },
      maghrib: { enabled: true, durationMinutes: 15, ihtiyatMinutes: 2 },
      isha: { enabled: true, durationMinutes: 15, ihtiyatMinutes: 2 },
    },
    theme: 'system',
    prayerSource: 'hybrid',
  };
}

/**
 * Resolves the appropriate IANA timezone for Indonesian coordinates (WIB/WITA/WIT),
 * falling back to the system timezone for coordinates outside Indonesia.
 */
export function resolveLocationTimeZone(location: LocationConfig): {
  timeZone?: string;
  zoneLabel: string;
} {
  const { latitude, longitude } = location;
  const inIndonesia =
    latitude >= -11.5 &&
    latitude <= 6.5 &&
    longitude >= 94.5 &&
    longitude <= 141.5;

  if (!inIndonesia) {
    return { timeZone: undefined, zoneLabel: 'Lokal' };
  }
  if (longitude < 114.5) {
    return { timeZone: 'Asia/Jakarta', zoneLabel: 'WIB' };
  }
  if (longitude < 126.5) {
    return { timeZone: 'Asia/Makassar', zoneLabel: 'WITA' };
  }
  return { timeZone: 'Asia/Jayapura', zoneLabel: 'WIT' };
}

export function getCivilDateParts(
  date: Date,
  timeZone?: string
): { year: number; month: number; day: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getDate());
  return { year, month, day };
}

export function buildCivilDateKey(
  year: number,
  month: number,
  day: number
): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function zonedCivilTimeToDate(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
  timeZone?: string
): Date {
  if (!timeZone) {
    return new Date(year, month - 1, day, hours, minutes, 0, 0);
  }

  const approxUtc = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(approxUtc);
  const tzYear = Number(parts.find((p) => p.type === 'year')?.value ?? year);
  const tzMonth = Number(parts.find((p) => p.type === 'month')?.value ?? month);
  const tzDay = Number(parts.find((p) => p.type === 'day')?.value ?? day);
  const tzHour = Number(parts.find((p) => p.type === 'hour')?.value ?? hours) % 24;
  const tzMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? minutes);
  const tzSecond = Number(parts.find((p) => p.type === 'second')?.value ?? 0);

  const desiredUtcMs = Date.UTC(year, month - 1, day, hours, minutes, 0, 0);
  const actualTzAsUtcMs = Date.UTC(
    tzYear,
    tzMonth - 1,
    tzDay,
    tzHour,
    tzMinute,
    tzSecond,
    0
  );
  return new Date(approxUtc.getTime() + (desiredUtcMs - actualTzAsUtcMs));
}

function addDaysToCivilDate(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number } {
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

/**
 * Kemenag RI standard calculation parameters:
 * Fajr angle 20°, Isha angle 18°, Shafi madhab.
 */
export function createKemenagParams() {
  const params = CalculationMethod.Singapore();
  params.fajrAngle = 20;
  params.ishaAngle = 18;
  params.madhab = Madhab.Shafi;
  return params;
}

export function calculateScheduleForCivilDate(
  year: number,
  month: number,
  day: number,
  settings: AppSettings,
  apiOverrides?: DailyPrayerOverrides | null
): ScheduledPrayer[] {
  const coords = new Coordinates(
    settings.location.latitude,
    settings.location.longitude
  );
  const params = createKemenagParams();
  // adhan reads local getFullYear()/getMonth()/getDate() from the Date object
  const civilDate = new Date(year, month - 1, day, 12, 0, 0);
  const times = new PrayerTimes(coords, civilDate, params);

  const rawMap: Record<PrayerKey, Date> = {
    fajr: times.fajr,
    dhuhr: times.dhuhr,
    asr: times.asr,
    maghrib: times.maghrib,
    isha: times.isha,
  };

  const { timeZone } = resolveLocationTimeZone(settings.location);
  const targetDateKey = buildCivilDateKey(year, month, day);
  const canUseOverrides =
    settings.prayerSource === 'hybrid' &&
    apiOverrides &&
    apiOverrides.dateKey === targetDateKey;

  return PRAYER_ORDER.map((key) => {
    const cfg = settings.prayers[key];
    let baseTime = rawMap[key];

    if (canUseOverrides) {
      const overrideStr = apiOverrides.timings[key];
      const match =
        typeof overrideStr === 'string'
          ? overrideStr.match(/^(\d{1,2}):(\d{2})/)
          : null;
      if (match) {
        baseTime = zonedCivilTimeToDate(
          year,
          month,
          day,
          Number(match[1]),
          Number(match[2]),
          timeZone
        );
      }
    }

    const adjustedTime = new Date(
      baseTime.getTime() + cfg.ihtiyatMinutes * 60_000
    );
    const lockTriggerTime = new Date(adjustedTime.getTime() - PRE_LOCK_LEAD_MS);
    const lockEndTime = new Date(
      lockTriggerTime.getTime() + cfg.durationMinutes * 60_000
    );

    return {
      key,
      label: PRAYER_LABELS[key],
      time: adjustedTime,
      lockTriggerTime,
      lockEndTime,
      enabled: cfg.enabled,
      durationMinutes: cfg.durationMinutes,
      ihtiyatMinutes: cfg.ihtiyatMinutes,
    };
  });
}

export function calculateDailySchedule(
  date: Date,
  settings: AppSettings,
  apiOverrides?: DailyPrayerOverrides | null
): ScheduledPrayer[] {
  const { timeZone } = resolveLocationTimeZone(settings.location);
  const { year, month, day } = getCivilDateParts(date, timeZone);
  return calculateScheduleForCivilDate(
    year,
    month,
    day,
    settings,
    apiOverrides
  );
}

export function buildWindowId(
  prayer: ScheduledPrayer,
  timeZone?: string
): string {
  const { year, month, day } = getCivilDateParts(prayer.time, timeZone);
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}:${prayer.key}`;
}

export interface NextPrayerInfo {
  prayer: ScheduledPrayer;
  isTomorrow: boolean;
  remainingMs: number;
}

export function findNextPrayer(
  now: Date,
  settings: AppSettings,
  apiOverrides?: DailyPrayerOverrides | null
): NextPrayerInfo {
  const { timeZone } = resolveLocationTimeZone(settings.location);
  const todayParts = getCivilDateParts(now, timeZone);
  const tomorrowParts = addDaysToCivilDate(
    todayParts.year,
    todayParts.month,
    todayParts.day,
    1
  );
  const nowMs = now.getTime();

  const todaySchedule = calculateScheduleForCivilDate(
    todayParts.year,
    todayParts.month,
    todayParts.day,
    settings,
    apiOverrides
  );
  const upcomingToday = todaySchedule.find((p) => p.time.getTime() > nowMs);
  if (upcomingToday) {
    return {
      prayer: upcomingToday,
      isTomorrow: false,
      remainingMs: Math.max(0, upcomingToday.time.getTime() - nowMs),
    };
  }

  const tomorrowSchedule = calculateScheduleForCivilDate(
    tomorrowParts.year,
    tomorrowParts.month,
    tomorrowParts.day,
    settings,
    apiOverrides
  );
  const upcomingTomorrow =
    tomorrowSchedule.find((p) => p.time.getTime() > nowMs) ??
    tomorrowSchedule[0];

  return {
    prayer: upcomingTomorrow,
    isTomorrow: true,
    remainingMs: Math.max(0, upcomingTomorrow.time.getTime() - nowMs),
  };
}

export interface ActiveLockMatch {
  prayer: ScheduledPrayer;
  windowId: string;
}

/**
 * Checks whether `now` falls inside any enabled prayer's automatic lock window
 * ([prayerTime - 1 min, prayerTime - 1 min + durationMinutes)).
 * Respects emergency 5-minute cooldown and already-completed windows.
 */
export function collectUpcomingLockWindows(
  now: Date,
  settings: AppSettings,
  apiOverrides?: DailyPrayerOverrides | null
): ActiveLockMatch[] {
  const { timeZone } = resolveLocationTimeZone(settings.location);
  const todayParts = getCivilDateParts(now, timeZone);
  const prevParts = addDaysToCivilDate(
    todayParts.year,
    todayParts.month,
    todayParts.day,
    -1
  );
  const nextParts = addDaysToCivilDate(
    todayParts.year,
    todayParts.month,
    todayParts.day,
    1
  );

  const candidates = [
    ...calculateScheduleForCivilDate(
      prevParts.year,
      prevParts.month,
      prevParts.day,
      settings,
      apiOverrides
    ),
    ...calculateScheduleForCivilDate(
      todayParts.year,
      todayParts.month,
      todayParts.day,
      settings,
      apiOverrides
    ),
    ...calculateScheduleForCivilDate(
      nextParts.year,
      nextParts.month,
      nextParts.day,
      settings,
      apiOverrides
    ),
  ];

  return candidates.map((prayer) => ({
    prayer,
    windowId: buildWindowId(prayer, timeZone),
  }));
}

export function findActiveLockWindow(
  now: Date,
  settings: AppSettings,
  cooldownUntilMs: number | null,
  completedWindowIds: ReadonlySet<string>,
  apiOverrides?: DailyPrayerOverrides | null
): ActiveLockMatch | null {
  const nowMs = now.getTime();
  if (cooldownUntilMs !== null && nowMs < cooldownUntilMs) {
    return null;
  }

  for (const { prayer, windowId } of collectUpcomingLockWindows(
    now,
    settings,
    apiOverrides
  )) {
    if (!prayer.enabled) continue;
    if (completedWindowIds.has(windowId)) continue;

    if (
      nowMs >= prayer.lockTriggerTime.getTime() &&
      nowMs < prayer.lockEndTime.getTime()
    ) {
      return { prayer, windowId };
    }
  }

  return null;
}

export function validateCoordinates(
  latRaw: string,
  lngRaw: string
):
  | { valid: true; latitude: number; longitude: number }
  | { valid: false; error: string } {
  const latStr = latRaw.trim().replace(',', '.');
  const lngStr = lngRaw.trim().replace(',', '.');

  if (!latStr || !lngStr) {
    return {
      valid: false,
      error: 'Lintang (Latitude) dan Bujur (Longitude) wajib diisi.',
    };
  }

  const latitude = Number(latStr);
  const longitude = Number(lngStr);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      valid: false,
      error: 'Lintang (Latitude) harus berupa angka antara -90 hingga 90.',
    };
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      valid: false,
      error: 'Bujur (Longitude) harus berupa angka antara -180 hingga 180.',
    };
  }

  return {
    valid: true,
    latitude: Number(latitude.toFixed(4)),
    longitude: Number(longitude.toFixed(4)),
  };
}

export function roundCoordinate(value: number): number {
  return Number(value.toFixed(4));
}

export type GoogleMapsParseResult =
  | { valid: true; latitude: number; longitude: number }
  | { valid: false; error: string };

/**
 * Extracts latitude and longitude from Google Maps URLs, supporting:
 * - `@lat,lng` (e.g. https://www.google.com/maps/@-6.2846,106.8414,17z)
 * - `?q=lat,lng`, `&q=lat,lng`, `?ll=lat,lng`, `?query=lat,lng`, `?center=lat,lng`
 * - `!3dlat!4dlng` (place data pin format)
 */
export function parseGoogleMapsUrl(rawInput: string): GoogleMapsParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Tempel tautan Google Maps yang berisi koordinat lokasi.',
    };
  }

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    decoded = trimmed;
  }

  const patterns: RegExp[] = [
    /[?&](?:q|query|ll|center)=\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
    /@\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ];

  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return {
          valid: true,
          latitude: roundCoordinate(lat),
          longitude: roundCoordinate(lng),
        };
      }
    }
  }

  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(trimmed)) {
    return {
      valid: false,
      error:
        'Tautan pendek (maps.app.goo.gl) belum memuat koordinat. Buka tautan di browser terlebih dahulu lalu salin URL lengkap yang memuat @lat,lng atau ?q=lat,lng.',
    };
  }

  return {
    valid: false,
    error:
      'Koordinat tidak ditemukan dalam URL. Gunakan format Google Maps yang memuat @lat,lng atau ?q=lat,lng.',
  };
}

export interface EmergencyEvaluation {
  charCount: number;
  minChars: number;
  meetsLength: boolean;
  canUnlock: boolean;
}

export function evaluateEmergencyAccess(
  reason: string,
  waitSecondsRemaining: number
): EmergencyEvaluation {
  const charCount = reason.trim().length;
  const meetsLength = charCount >= EMERGENCY_MIN_CHARS;
  return {
    charCount,
    minChars: EMERGENCY_MIN_CHARS,
    meetsLength,
    canUnlock: meetsLength && waitSecondsRemaining <= 0,
  };
}

export function clampDurationMinutes(value: number): number {
  if (!Number.isFinite(value)) return 15;
  return Math.min(120, Math.max(1, Math.round(value)));
}

export function clampIhtiyatMinutes(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(30, Math.max(-30, Math.round(value)));
}

export function formatClockTime(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatClockWithSeconds(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export function formatMinutesSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatIndonesianDate(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatIhtiyatLabel(minutes: number): string {
  if (minutes === 0) return '0 mnt';
  return minutes > 0 ? `+${minutes} mnt` : `${minutes} mnt`;
}
