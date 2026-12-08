import test from 'node:test';
import assert from 'node:assert/strict';
import type { DailyPrayerOverrides } from '../types/prayer';
import {
  buildAladhanTimingsUrl,
  parseAladhanTimeString,
  validateAladhanTimings,
} from './prayerApi';
import {
  calculateDailySchedule,
  calculateScheduleForCivilDate,
  createDefaultSettings,
  formatClockTime,
} from './prayerEngine';

test('buildAladhanTimingsUrl targets Aladhan v1 timings endpoint with Kemenag method=20', () => {
  const settings = createDefaultSettings();
  const url = buildAladhanTimingsUrl(
    { year: 2026, month: 12, day: 8 },
    settings.location
  );
  assert.ok(url.startsWith('https://api.aladhan.com/v1/timings/08-12-2026?'));
  assert.ok(url.includes('method=20'));
  assert.ok(url.includes(`latitude=${settings.location.latitude}`));
  assert.ok(url.includes(`longitude=${settings.location.longitude}`));
});

test('parseAladhanTimeString handles timezone suffixes and rejects malformed strings', () => {
  assert.deepEqual(parseAladhanTimeString('04:22 (WIB)'), {
    hours: 4,
    minutes: 22,
  });
  assert.deepEqual(parseAladhanTimeString('18:05'), {
    hours: 18,
    minutes: 5,
  });
  assert.equal(parseAladhanTimeString('25:00'), null);
  assert.equal(parseAladhanTimeString('invalid'), null);
});

test('validateAladhanTimings accepts valid Kemenag timings and rejects >30m drift or disordered times', () => {
  const settings = createDefaultSettings();
  settings.prayers.fajr.ihtiyatMinutes = 0;
  settings.prayers.dhuhr.ihtiyatMinutes = 0;
  settings.prayers.asr.ihtiyatMinutes = 0;
  settings.prayers.maghrib.ihtiyatMinutes = 0;
  settings.prayers.isha.ihtiyatMinutes = 0;

  const dateParts = { year: 2026, month: 12, day: 8 };
  const localSchedule = calculateScheduleForCivilDate(
    dateParts.year,
    dateParts.month,
    dateParts.day,
    settings
  );

  const validRaw: Record<string, string> = {
    Fajr: formatClockTime(localSchedule[0].time, 'Asia/Jakarta'),
    Dhuhr: formatClockTime(localSchedule[1].time, 'Asia/Jakarta'),
    Asr: formatClockTime(localSchedule[2].time, 'Asia/Jakarta'),
    Maghrib: formatClockTime(localSchedule[3].time, 'Asia/Jakarta'),
    Isha: formatClockTime(localSchedule[4].time, 'Asia/Jakarta'),
  };

  const validated = validateAladhanTimings(
    validRaw,
    localSchedule,
    dateParts,
    'Asia/Jakarta'
  );
  assert.ok(validated !== null);
  assert.equal(validated.fajr, validRaw.Fajr);

  // Drifted Fajr by 3 hours -> rejected by ±30-minute sanity guard
  const spoofedRaw = { ...validRaw, Fajr: '01:00' };
  assert.equal(
    validateAladhanTimings(spoofedRaw, localSchedule, dateParts, 'Asia/Jakarta'),
    null
  );

  // Non-ascending times -> rejected
  const disorderedRaw = { ...validRaw, Dhuhr: validRaw.Fajr };
  assert.equal(
    validateAladhanTimings(
      disorderedRaw,
      localSchedule,
      dateParts,
      'Asia/Jakarta'
    ),
    null
  );
});

test('calculateDailySchedule applies Aladhan overrides in hybrid mode and ignores them in offline mode', () => {
  const settings = createDefaultSettings();
  settings.prayers.dhuhr.ihtiyatMinutes = 2;

  const sampleDate = new Date('2026-12-08T08:00:00+07:00');
  const overrides: DailyPrayerOverrides = {
    dateKey: '2026-12-08',
    latitude: settings.location.latitude,
    longitude: settings.location.longitude,
    source: 'aladhan-kemenag',
    fetchedAtMs: sampleDate.getTime(),
    timings: {
      fajr: '04:10',
      dhuhr: '11:50',
      asr: '15:15',
      maghrib: '18:00',
      isha: '19:15',
    },
  };

  settings.prayerSource = 'hybrid';
  const hybridSchedule = calculateDailySchedule(sampleDate, settings, overrides);
  const hybridDhuhr = hybridSchedule.find((p) => p.key === 'dhuhr');
  assert.ok(hybridDhuhr);
  // 11:50 base + 2 min ihtiyat = 11:52 WIB
  assert.equal(formatClockTime(hybridDhuhr.time, 'Asia/Jakarta'), '11:52');

  settings.prayerSource = 'offline';
  const offlineSchedule = calculateDailySchedule(
    sampleDate,
    settings,
    overrides
  );
  const offlineDhuhr = offlineSchedule.find((p) => p.key === 'dhuhr');
  const pureOffline = calculateDailySchedule(sampleDate, settings);
  const pureOfflineDhuhr = pureOffline.find((p) => p.key === 'dhuhr');
  assert.ok(offlineDhuhr && pureOfflineDhuhr);
  assert.equal(
    offlineDhuhr.time.getTime(),
    pureOfflineDhuhr.time.getTime()
  );
});
