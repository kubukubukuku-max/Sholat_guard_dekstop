import {
  CloudSun,
  Download,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  TimerOff,
  X,
} from 'lucide-react';
import type {
  LocationConfig,
  PrayerKey,
  PrayerScheduleSource,
  ProcessGuardReport,
  ProcessGuardSettings,
  ScheduledPrayer,
} from '../types/prayer';
import {
  formatClockTime,
  formatClockWithSeconds,
  formatCountdown,
  formatIhtiyatLabel,
  formatIndonesianDate,
  formatMinutesSeconds,
  resolveLocationTimeZone,
  type NextPrayerInfo,
} from '../utils/prayerEngine';
import type { UpdateInfo } from '../utils/updater';
import { ToggleSwitch } from './ToggleSwitch';

interface HomeViewProps {
  now: Date;
  location: LocationConfig;
  schedule: ScheduledPrayer[];
  nextPrayer: NextPrayerInfo;
  scheduleSource: PrayerScheduleSource;
  processGuard: ProcessGuardSettings;
  lastGuardReport: ProcessGuardReport | null;
  cooldownRemainingMs: number;
  availableUpdate: UpdateInfo | null;
  updateFeedback: string | null;
  onOpenExternalUrl: (url: string, feedbackMessage?: string) => void;
  onDismissUpdate: () => void;
  onTogglePrayer: (key: PrayerKey, enabled: boolean) => void;
  onTestLockScreen: () => void;
  onClearCooldown: () => void;
}

const PRAYER_ICONS: Record<PrayerKey, typeof Sun> = {
  fajr: Sunrise,
  dhuhr: Sun,
  asr: CloudSun,
  maghrib: Sunset,
  isha: Moon,
};

export function HomeView({
  now,
  location,
  schedule,
  nextPrayer,
  scheduleSource,
  processGuard,
  lastGuardReport,
  cooldownRemainingMs,
  availableUpdate,
  updateFeedback,
  onOpenExternalUrl,
  onDismissUpdate,
  onTogglePrayer,
  onTestLockScreen,
  onClearCooldown,
}: HomeViewProps) {
  const activeCount = schedule.filter((item) => item.enabled).length;
  const activeBlacklistCount = processGuard.blacklist.filter(
    (rule) => rule.enabled
  ).length;
  const nowMs = now.getTime();
  const { timeZone, zoneLabel } = resolveLocationTimeZone(location);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      {/* Contextual top header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5DDD0] pb-6 dark:border-[#2E2720]">
        <div className="space-y-1">
          <p className="text-sm text-[#6B5E50] dark:text-[#A89B8B]">
            {formatIndonesianDate(now, timeZone)}
          </p>
          <div className="flex items-baseline gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-[#241E18] dark:text-[#F2ECE2]">
              Jadwal Shalat Hari Ini
            </h1>
            <span className="font-mono text-sm tabular-nums text-[#7C6E5F] dark:text-[#9E9080]">
              {formatClockWithSeconds(now, timeZone)} {zoneLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onTestLockScreen}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#8C5A32] px-4 py-2 text-sm font-medium text-[#FDFBF7] whitespace-nowrap transition-colors duration-150 hover:bg-[#764B28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E] dark:focus-visible:outline-[#C8935B]"
        >
          <Lock aria-hidden="true" className="h-4 w-4 stroke-[1.75]" />
          <span>Tes Layar Blokir</span>
        </button>
      </header>

      {/* Update available notification banner */}
      {availableUpdate && (
        <section
          aria-label="Pembaruan aplikasi tersedia"
          data-testid="update-banner"
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#D8BFA3] bg-[#F5ECE0] px-5 py-4 dark:border-[#55422D] dark:bg-[#272018]"
        >
          <div className="flex min-w-0 items-start gap-3">
            <Download
              aria-hidden="true"
              className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#8C5A32] dark:text-[#C8935B]"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <p className="text-sm font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                  Pembaruan tersedia: v{availableUpdate.latestVersion}
                </p>
                <span className="font-mono text-xs tabular-nums text-[#7C6E5F] dark:text-[#A89B8B]">
                  Versi saat ini v{availableUpdate.currentVersion}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#5F5347] dark:text-[#B5A898]">
                {availableUpdate.releaseNotes}
              </p>
              {updateFeedback && (
                <p
                  aria-live="polite"
                  data-testid="update-open-feedback"
                  className="text-xs font-medium text-[#8C5A32] dark:text-[#C8935B]"
                >
                  {updateFeedback}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={() =>
                onOpenExternalUrl(
                  availableUpdate.downloadUrl,
                  'Membuka unduhan di browser...'
                )
              }
              className="pointer-events-auto cursor-pointer inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#8C5A32] px-3.5 text-xs font-medium text-[#FDFBF7] whitespace-nowrap transition-colors duration-150 hover:bg-[#764B28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E]"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Update Sekarang</span>
            </button>
            <button
              type="button"
              onClick={onDismissUpdate}
              aria-label="Tutup notifikasi pembaruan"
              className="cursor-pointer flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#6B5E50] transition-colors hover:border-[#D8C5AE] hover:bg-[#EDE2D3] hover:text-[#241E18] dark:text-[#A89B8B] dark:hover:border-[#4A3B2A] dark:hover:bg-[#31281F] dark:hover:text-[#F2ECE2]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Active 5-minute emergency cooldown notice */}
      {cooldownRemainingMs > 0 && (
        <section
          aria-live="polite"
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#D8BFA3] bg-[#F3E9DC] px-5 py-4 dark:border-[#55422D] dark:bg-[#2A2219]"
        >
          <div className="flex items-start gap-3">
            <TimerOff
              aria-hidden="true"
              className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#8C5A32] dark:text-[#C8935B]"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                Jeda akses darurat aktif —{' '}
                <span className="font-mono tabular-nums">
                  {formatMinutesSeconds(cooldownRemainingMs)}
                </span>{' '}
                tersisa
              </p>
              <p className="text-xs text-[#6B5E50] dark:text-[#B1A393]">
                Penguncian layar otomatis ditunda sementara selama 5 menit sejak pembukaan darurat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearCooldown}
            className="shrink-0 self-start sm:self-center rounded-lg border border-[#CBB499] bg-[#FDFBF7] px-3 py-1.5 text-xs font-medium text-[#241E18] whitespace-nowrap transition-colors duration-150 hover:bg-[#EFE7DA] dark:border-[#4A3B2A] dark:bg-[#211D18] dark:text-[#F2ECE2] dark:hover:bg-[#312A22]"
          >
            Aktifkan Kembali
          </button>
        </section>
      )}

      {/* Primary Focal Anchor: Next Prayer Countdown */}
      <section
        aria-label="Hitung mundur shalat berikutnya"
        className="rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] p-6 sm:p-8 dark:border-[#332C24] dark:bg-[#211D18]"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B5E50] dark:text-[#A89B8B]">
              <span>
                {nextPrayer.isTomorrow
                  ? 'Shalat Berikutnya (Besok)'
                  : 'Shalat Berikutnya'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{location.cityName}</span>
              <span aria-hidden="true">·</span>
              <span>
                {scheduleSource === 'aladhan-kemenag'
                  ? 'Aladhan API · Kemenag RI'
                  : 'Offline · Kemenag RI'}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#241E18] dark:text-[#F2ECE2]">
                {nextPrayer.prayer.label}
              </h2>
              <span className="font-mono text-lg sm:text-xl font-medium tabular-nums text-[#8C5A32] dark:text-[#C8935B]">
                {formatClockTime(nextPrayer.prayer.time, timeZone)} {zoneLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#6B5E50] dark:text-[#A89B8B]">
              {nextPrayer.prayer.enabled ? (
                <>
                  <span>
                    Layar terkunci otomatis pukul{' '}
                    <strong className="font-mono font-medium tabular-nums text-[#241E18] dark:text-[#F2ECE2]">
                      {formatClockTime(nextPrayer.prayer.lockTriggerTime, timeZone)}
                    </strong>{' '}
                    (1 menit sebelumnya)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Durasi {nextPrayer.prayer.durationMinutes} menit
                  </span>
                </>
              ) : (
                <span>
                  Penguncian otomatis untuk waktu {nextPrayer.prayer.label} sedang nonaktif
                </span>
              )}
            </div>
          </div>

          <div className="md:text-right">
            <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
              Sisa waktu menuju azan
            </p>
            <p
              data-testid="next-prayer-countdown"
              className="mt-1 font-mono text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums text-[#241E18] dark:text-[#F2ECE2]"
            >
              {formatCountdown(nextPrayer.remainingMs)}
            </p>
          </div>
        </div>
      </section>

      {/* Security-First Process Guard status summary */}
      <section
        aria-label="Status keamanan proses dan perlindungan perbankan"
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E5DDD0] bg-[#FDFBF7] px-5 py-4 dark:border-[#332C24] dark:bg-[#211D18]"
      >
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9DEC9] bg-[#EDF5EE] text-[#3A6B44] dark:border-[#2F4E35] dark:bg-[#1C2A1F] dark:text-[#7BBF88]"
          >
            <ShieldCheck className="h-4 w-4 stroke-[1.8]" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                {processGuard.enabled
                  ? processGuard.dryRun
                    ? 'Process Guard: Mode Simulasi (Dry-Run)'
                    : 'Process Guard: Auto-Close Aktif'
                  : 'Process Guard: Nonaktif'}
              </p>
              <span className="rounded-md bg-[#EDF5EE] px-2 py-0.5 text-[11px] font-medium text-[#3A6B44] dark:bg-[#1C2A1F] dark:text-[#7BBF88]">
                Perlindungan Perbankan & Sistem Kritis Terkunci Aktif
              </span>
            </div>
            <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
              {activeBlacklistCount} aturan aplikasi distraksi aktif · Browser,
              aplikasi bank, VPN & proses OS selalu kebal terminasi.
              {lastGuardReport && (
                <>
                  {' '}
                  Audit terakhir: {lastGuardReport.closed.length} target,{' '}
                  {lastGuardReport.protectedSkipped.length} aplikasi dilindungi
                  dilewati.
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Daily 5 Prayer Schedule with ON/OFF Switches */}
      <section aria-labelledby="schedule-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2
            id="schedule-heading"
            className="text-base font-semibold text-[#241E18] dark:text-[#F2ECE2]"
          >
            Lima Waktu Shalat
          </h2>
          <p className="text-xs text-[#6B5E50] tabular-nums dark:text-[#A89B8B]">
            {activeCount} dari 5 waktu aktif dikunci
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] divide-y divide-[#ECE4D8] dark:border-[#332C24] dark:bg-[#211D18] dark:divide-[#2D2720]">
          {schedule.map((prayer) => {
            const Icon = PRAYER_ICONS[prayer.key];
            const isNext =
              !nextPrayer.isTomorrow && nextPrayer.prayer.key === prayer.key;
            const isPast = prayer.time.getTime() <= nowMs;
            const statusText = isNext
              ? 'Berikutnya'
              : isPast
                ? 'Selesai'
                : 'Terjadwal';

            return (
              <div
                key={prayer.key}
                data-testid={`prayer-row-${prayer.key}`}
                className={`flex items-center justify-between gap-4 px-5 py-4 transition-colors duration-150 ${
                  isNext
                    ? 'bg-[#F5EFE5]/80 dark:bg-[#2A241E]'
                    : 'hover:bg-[#F8F4EC]/70 dark:hover:bg-[#26211B]/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                      isNext
                        ? 'border-[#D9C6AE] bg-[#EFE5D6] text-[#8C5A32] dark:border-[#55422D] dark:bg-[#33281D] dark:text-[#C8935B]'
                        : 'border-[#E8E0D3] bg-[#F6F2EB] text-[#6B5E50] dark:border-[#342D25] dark:bg-[#1B1814] dark:text-[#9A8D7D]'
                    }`}
                  >
                    <Icon className="h-4 w-4 stroke-[1.75]" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm sm:text-[15px] font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                        {prayer.label}
                      </span>
                      <span
                        className={`text-xs ${
                          isNext
                            ? 'font-medium text-[#8C5A32] dark:text-[#C8935B]'
                            : 'text-[#827465] dark:text-[#8E8172]'
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#6B5E50] tabular-nums dark:text-[#A89B8B]">
                      Durasi {prayer.durationMinutes} mnt · Ihtiyat{' '}
                      {formatIhtiyatLabel(prayer.ihtiyatMinutes)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4 sm:gap-6">
                  <div className="text-right">
                    <p className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[#241E18] dark:text-[#F2ECE2]">
                      {formatClockTime(prayer.time, timeZone)}
                    </p>
                    <p className="text-[11px] text-[#7C6E5F] dark:text-[#96897A]">
                      {prayer.enabled ? 'Blokir aktif' : 'Nonaktif'}
                    </p>
                  </div>

                  <ToggleSwitch
                    checked={prayer.enabled}
                    onChange={(nextVal) => onTogglePrayer(prayer.key, nextVal)}
                    ariaLabel={`Aktifkan layar blokir untuk ${prayer.label}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
