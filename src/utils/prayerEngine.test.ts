import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWindowId,
  calculateDailySchedule,
  collectUpcomingLockWindows,
  createDefaultSettings,
  createKemenagParams,
  EMERGENCY_COOLDOWN_MS,
  evaluateEmergencyAccess,
  findActiveLockWindow,
  findNextPrayer,
  formatCountdown,
  formatMinutesSeconds,
  parseGoogleMapsUrl,
  validateCoordinates,
} from './prayerEngine';

test('default location is Pasar Minggu, Jakarta Selatan with +2m Kemenag ihtiyat', () => {
  const defaults = createDefaultSettings();
  assert.equal(defaults.location.latitude, -6.2846);
  assert.equal(defaults.location.longitude, 106.8414);
  assert.match(defaults.location.cityName, /Pasar Minggu/i);
  for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
    assert.equal(defaults.prayers[key].ihtiyatMinutes, 2);
  }
});

test('parseGoogleMapsUrl extracts @lat,lng, ?q=lat,lng, and !3d!4d formats', () => {
  const atUrl = parseGoogleMapsUrl(
    'https://www.google.com/maps/place/Pasar+Minggu/@-6.2846123,106.8414456,17z/data=!3m1!4b1'
  );
  assert.equal(atUrl.valid, true);
  if (atUrl.valid) {
    assert.equal(atUrl.latitude, -6.2846);
    assert.equal(atUrl.longitude, 106.8414);
  }

  const queryUrl = parseGoogleMapsUrl(
    'https://maps.google.com/?q=-7.7956,110.3695'
  );
  assert.equal(queryUrl.valid, true);
  if (queryUrl.valid) {
    assert.equal(queryUrl.latitude, -7.7956);
    assert.equal(queryUrl.longitude, 110.3695);
  }

  const encodedQueryUrl = parseGoogleMapsUrl(
    'https://www.google.com/maps/search/?api=1&query=-6.9175%2C107.6191'
  );
  assert.equal(encodedQueryUrl.valid, true);
  if (encodedQueryUrl.valid) {
    assert.equal(encodedQueryUrl.latitude, -6.9175);
    assert.equal(encodedQueryUrl.longitude, 107.6191);
  }

  const shortUrl = parseGoogleMapsUrl('https://maps.app.goo.gl/xyz123');
  assert.equal(shortUrl.valid, false);
});

test('Kemenag RI parameters strictly enforce Fajr 20° and Isha 18°', () => {
  const params = createKemenagParams();
  assert.equal(params.fajrAngle, 20);
  assert.equal(params.ishaAngle, 18);
});

test('calculateDailySchedule produces 5 ordered prayers with ihtiyat and 1-minute pre-lock', () => {
  const settings = createDefaultSettings();
  settings.prayers.dhuhr.ihtiyatMinutes = 4;
  settings.prayers.dhuhr.durationMinutes = 20;

  const baseSettings = createDefaultSettings();
  baseSettings.prayers.dhuhr.ihtiyatMinutes = 0;

  const date = new Date(2026, 10, 30, 8, 0, 0);
  const baseSchedule = calculateDailySchedule(date, baseSettings);
  const adjustedSchedule = calculateDailySchedule(date, settings);

  assert.equal(adjustedSchedule.length, 5);
  for (let i = 1; i < adjustedSchedule.length; i++) {
    assert.ok(
      adjustedSchedule[i].time.getTime() > adjustedSchedule[i - 1].time.getTime(),
      'Prayers must be strictly ascending in time'
    );
  }

  const baseDhuhr = baseSchedule[1];
  const adjDhuhr = adjustedSchedule[1];
  assert.equal(
    adjDhuhr.time.getTime() - baseDhuhr.time.getTime(),
    4 * 60_000,
    'Ihtiyat +4 minutes should shift prayer time by +4 minutes'
  );
  assert.equal(
    adjDhuhr.time.getTime() - adjDhuhr.lockTriggerTime.getTime(),
    60_000,
    'Auto-lock must trigger exactly 1 minute before prayer time'
  );
  assert.equal(
    adjDhuhr.lockEndTime.getTime() - adjDhuhr.lockTriggerTime.getTime(),
    20 * 60_000,
    'Auto-lock duration must match configured durationMinutes'
  );
});

test('findActiveLockWindow triggers at T-1m, respects enabled flag, completed set, and 5-min cooldown', () => {
  const settings = createDefaultSettings();
  const sampleDate = new Date(2026, 10, 30, 12, 0, 0);
  const schedule = calculateDailySchedule(sampleDate, settings);
  const dhuhr = schedule[1];

  // 2 seconds before lock trigger -> not locked yet
  const beforeTrigger = new Date(dhuhr.lockTriggerTime.getTime() - 2_000);
  assert.equal(findActiveLockWindow(beforeTrigger, settings, null, new Set()), null);

  // Exactly at lock trigger (1 minute before Dhuhr) -> locks
  const atTrigger = new Date(dhuhr.lockTriggerTime.getTime());
  const match = findActiveLockWindow(atTrigger, settings, null, new Set());
  assert.ok(match !== null);
  assert.equal(match.prayer.key, 'dhuhr');

  // When emergency 5-minute cooldown is active -> does not re-lock
  const cooldownUntil = atTrigger.getTime() + EMERGENCY_COOLDOWN_MS;
  assert.equal(
    findActiveLockWindow(new Date(atTrigger.getTime() + 60_000), settings, cooldownUntil, new Set()),
    null
  );

  // When prayer is disabled -> does not lock
  const disabledSettings = createDefaultSettings();
  disabledSettings.prayers.dhuhr.enabled = false;
  assert.equal(
    findActiveLockWindow(atTrigger, disabledSettings, null, new Set()),
    null
  );

  // When window already completed -> does not re-lock
  const completed = new Set([buildWindowId(dhuhr, 'Asia/Jakarta')]);
  assert.equal(findActiveLockWindow(atTrigger, settings, null, completed), null);
});

test('findNextPrayer rolls over to tomorrow Fajr after Isha has passed', () => {
  const settings = createDefaultSettings();
  // 23:50 WIB in Jakarta -> after Isha, so next prayer must be tomorrow's Subuh
  const lateNightJakarta = new Date('2026-11-30T23:50:00+07:00');
  const next = findNextPrayer(lateNightJakarta, settings);
  assert.equal(next.prayer.key, 'fajr');
  assert.equal(next.isTomorrow, true);
  assert.ok(next.remainingMs > 0);
});

test('evaluateEmergencyAccess requires >= 40 trimmed chars AND 0 wait seconds', () => {
  const shortReason = '   terlalu pendek   ';
  const shortEval = evaluateEmergencyAccess(shortReason, 0);
  assert.equal(shortEval.meetsLength, false);
  assert.equal(shortEval.canUnlock, false);

  const validReason =
    'Saya harus segera menangani gangguan server produksi yang sedang down.';
  const waitingEval = evaluateEmergencyAccess(validReason, 8);
  assert.equal(waitingEval.meetsLength, true);
  assert.equal(waitingEval.canUnlock, false);

  const readyEval = evaluateEmergencyAccess(validReason, 0);
  assert.equal(readyEval.meetsLength, true);
  assert.equal(readyEval.canUnlock, true);
});

test('validateCoordinates validates bounds and formats clean numbers', () => {
  assert.equal(validateCoordinates('', '106.8').valid, false);
  assert.equal(validateCoordinates('-95', '106.8').valid, false);
  assert.equal(validateCoordinates('-6.2', '185').valid, false);

  const ok = validateCoordinates('-7,7956', '110.3695');
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.latitude, -7.7956);
    assert.equal(ok.longitude, 110.3695);
  }
});

test('countdown formatters pad values cleanly', () => {
  assert.equal(formatCountdown(3_661_000), '01:01:01');
  assert.equal(formatMinutesSeconds(5 * 60_000), '05:00');
  assert.equal(formatMinutesSeconds(0), '00:00');
});

test('collectUpcomingLockWindows defaults to 30 days ahead (160 windows) and supports daysAhead=1 (15 windows)', () => {
  const settings = createDefaultSettings();
  const sampleDate = new Date('2026-12-08T12:00:00+07:00');

  const thirtyDayWindows = collectUpcomingLockWindows(sampleDate, settings);
  assert.equal(thirtyDayWindows.length, 160);
  const uniqueThirtyIds = new Set(thirtyDayWindows.map((w) => w.windowId));
  assert.equal(uniqueThirtyIds.size, 160);

  const windows = collectUpcomingLockWindows(sampleDate, settings, null, 1);
  assert.equal(windows.length, 15);
  const uniqueIds = new Set(windows.map((w) => w.windowId));
  assert.equal(uniqueIds.size, 15);
  for (let i = 1; i < windows.length; i++) {
    assert.ok(
      windows[i].prayer.lockTriggerTime.getTime() >
        windows[i - 1].prayer.lockTriggerTime.getTime()
    );
  }
});
