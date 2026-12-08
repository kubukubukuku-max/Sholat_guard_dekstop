import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Link2,
  Lock,
  MapPin,
  Minus,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  CityPreset,
  PrayerKey,
  PrayerScheduleSource,
  PrayerSourceMode,
  ProcessGuardReport,
  ProcessGuardSettings,
  ScheduledPrayer,
  ThemeMode,
} from '../types/prayer';
import { INDONESIA_CITIES } from '../utils/cities';
import {
  clampDurationMinutes,
  clampIhtiyatMinutes,
  formatClockTime,
  formatIhtiyatLabel,
  parseGoogleMapsUrl,
  PRAYER_LABELS,
  PRAYER_ORDER,
  resolveLocationTimeZone,
  validateCoordinates,
} from '../utils/prayerEngine';
import {
  checkImmutableProtection,
  DISTRACTION_CATEGORY_LABELS,
  IMMUTABLE_PROTECTED_GROUPS,
  normalizeProcessIdentifier,
} from '../utils/processRegistry';
import {
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO,
  type UpdateCheckState,
} from '../utils/updater';
import { LocationMapPicker } from './LocationMapPicker';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsViewProps {
  settings: AppSettings;
  schedule: ScheduledPrayer[];
  scheduleSource: PrayerScheduleSource;
  lastGuardReport: ProcessGuardReport | null;
  isScanningProcesses: boolean;
  appVersion: string;
  updateState: UpdateCheckState;
  updateFeedback: string | null;
  onCheckUpdates: () => void;
  onOpenExternalUrl: (url: string, feedbackMessage?: string) => void;
  onSelectCity: (city: CityPreset) => void;
  onSaveManualLocation: (
    cityName: string,
    latitude: number,
    longitude: number
  ) => void;
  onUpdatePrayer: (
    key: PrayerKey,
    patch: Partial<{
      enabled: boolean;
      durationMinutes: number;
      ihtiyatMinutes: number;
    }>
  ) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangePrayerSource: (source: PrayerSourceMode) => void;
  onUpdateProcessGuard: (patch: Partial<ProcessGuardSettings>) => void;
  onRunDryRunScan: () => void;
  onResetDefaults: () => void;
}

export function SettingsView({
  settings,
  schedule,
  scheduleSource,
  lastGuardReport,
  isScanningProcesses,
  appVersion,
  updateState,
  updateFeedback,
  onCheckUpdates,
  onOpenExternalUrl,
  onSelectCity,
  onSaveManualLocation,
  onUpdatePrayer,
  onChangeTheme,
  onChangePrayerSource,
  onUpdateProcessGuard,
  onRunDryRunScan,
  onResetDefaults,
}: SettingsViewProps) {
  const [latInput, setLatInput] = useState(String(settings.location.latitude));
  const [lngInput, setLngInput] = useState(String(settings.location.longitude));
  const [labelInput, setLabelInput] = useState(settings.location.cityName);
  const [coordError, setCoordError] = useState<string | null>(null);
  const [coordSaved, setCoordSaved] = useState(false);

  const [mapsUrlInput, setMapsUrlInput] = useState('');
  const [mapsUrlError, setMapsUrlError] = useState<string | null>(null);
  const [mapsUrlStatus, setMapsUrlStatus] = useState<string | null>(null);

  const [newDistractionName, setNewDistractionName] = useState('');
  const [newDistractionExe, setNewDistractionExe] = useState('');
  const [blacklistAddError, setBlacklistAddError] = useState<string | null>(
    null
  );
  const [newWhitelistInput, setNewWhitelistInput] = useState('');

  useEffect(() => {
    setLatInput(String(settings.location.latitude));
    setLngInput(String(settings.location.longitude));
    setLabelInput(settings.location.cityName);
    setCoordError(null);
  }, [
    settings.location.latitude,
    settings.location.longitude,
    settings.location.cityName,
  ]);

  const scheduleMap = new Map(schedule.map((item) => [item.key, item]));
  const { timeZone } = resolveLocationTimeZone(settings.location);

  function applyCoordinatesFromExternalSource(
    nextLat: number,
    nextLng: number,
    customLabel?: string
  ) {
    const resolvedLabel =
      customLabel ??
      (settings.location.cityId === 'custom'
        ? settings.location.cityName
        : 'Lokasi Peta Pilihan');
    onSaveManualLocation(resolvedLabel, nextLat, nextLng);
    setLatInput(String(nextLat));
    setLngInput(String(nextLng));
    setCoordError(null);
  }

  function handleMapSelect(nextLat: number, nextLng: number) {
    applyCoordinatesFromExternalSource(nextLat, nextLng);
    setMapsUrlError(null);
    setMapsUrlStatus(null);
    setCoordSaved(true);
    window.setTimeout(() => setCoordSaved(false), 2000);
  }

  function applyGoogleMapsUrl(rawUrl: string, showErrorOnFailure: boolean) {
    const parsed = parseGoogleMapsUrl(rawUrl);
    if (!parsed.valid) {
      if (showErrorOnFailure) {
        setMapsUrlError(parsed.error);
      }
      setMapsUrlStatus(null);
      return false;
    }

    setMapsUrlError(null);
    applyCoordinatesFromExternalSource(
      parsed.latitude,
      parsed.longitude,
      'Lokasi Google Maps'
    );
    setMapsUrlStatus(
      `Koordinat diekstrak (${parsed.latitude.toFixed(4)}, ${parsed.longitude.toFixed(4)}) dan jadwal diperbarui.`
    );
    return true;
  }

  function handleMapsUrlChange(nextVal: string) {
    setMapsUrlInput(nextVal);
    if (!nextVal.trim()) {
      setMapsUrlError(null);
      setMapsUrlStatus(null);
      return;
    }
    // Auto-extract immediately if pasted URL already holds valid coordinates
    const parsed = parseGoogleMapsUrl(nextVal);
    if (parsed.valid) {
      applyGoogleMapsUrl(nextVal, false);
    } else {
      setMapsUrlError(null);
      setMapsUrlStatus(null);
    }
  }

  function handleMapsUrlSubmit(e: FormEvent) {
    e.preventDefault();
    applyGoogleMapsUrl(mapsUrlInput, true);
  }

  function handleCoordinateSubmit(e: FormEvent) {
    e.preventDefault();
    const result = validateCoordinates(latInput, lngInput);
    if (!result.valid) {
      setCoordError(result.error);
      setCoordSaved(false);
      return;
    }

    setCoordError(null);
    const cleanName = labelInput.trim() || 'Koordinat Manual';
    onSaveManualLocation(cleanName, result.latitude, result.longitude);
    setCoordSaved(true);
    window.setTimeout(() => setCoordSaved(false), 2500);
  }

  function handleToggleBlacklistRule(ruleId: string, enabled: boolean) {
    onUpdateProcessGuard({
      blacklist: settings.processGuard.blacklist.map((rule) =>
        rule.id === ruleId ? { ...rule, enabled } : rule
      ),
    });
  }

  function handleAddCustomBlacklist(e: FormEvent) {
    e.preventDefault();
    const exeNorm = normalizeProcessIdentifier(newDistractionExe);
    const label = newDistractionName.trim() || exeNorm;

    if (!exeNorm) {
      setBlacklistAddError(
        'Masukkan nama executable (mis. tiktok) atau macOS Bundle ID.'
      );
      return;
    }

    const protection = checkImmutableProtection(exeNorm);
    if (protection.protected) {
      setBlacklistAddError(
        `Ditolak (Security-First): "${exeNorm}" termasuk kategori terlindungi permanen (${protection.groupLabel}).`
      );
      return;
    }

    const alreadyExists = settings.processGuard.blacklist.some(
      (rule) =>
        rule.executables.includes(exeNorm) || rule.bundleIds.includes(exeNorm)
    );
    if (alreadyExists) {
      setBlacklistAddError(`"${exeNorm}" sudah ada di daftar distraksi.`);
      return;
    }

    setBlacklistAddError(null);
    const isBundleStyle = exeNorm.includes('.') && !exeNorm.endsWith('.exe');
    onUpdateProcessGuard({
      blacklist: [
        ...settings.processGuard.blacklist,
        {
          id: `custom-${Date.now()}`,
          name: label,
          category: 'custom',
          executables: isBundleStyle ? [] : [exeNorm],
          bundleIds: isBundleStyle ? [exeNorm] : [],
          enabled: true,
        },
      ],
    });
    setNewDistractionName('');
    setNewDistractionExe('');
  }

  function handleRemoveCustomBlacklist(ruleId: string) {
    onUpdateProcessGuard({
      blacklist: settings.processGuard.blacklist.filter(
        (rule) => rule.id !== ruleId
      ),
    });
  }

  function handleAddCustomWhitelist(e: FormEvent) {
    e.preventDefault();
    const norm = normalizeProcessIdentifier(newWhitelistInput);
    if (!norm) return;
    if (!settings.processGuard.customWhitelist.includes(norm)) {
      onUpdateProcessGuard({
        customWhitelist: [...settings.processGuard.customWhitelist, norm],
      });
    }
    setNewWhitelistInput('');
  }

  function handleRemoveCustomWhitelist(entry: string) {
    onUpdateProcessGuard({
      customWhitelist: settings.processGuard.customWhitelist.filter(
        (item) => item !== entry
      ),
    });
  }

  const themeOptions: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
    { id: 'system', label: 'Ikuti Sistem', icon: Monitor },
    { id: 'light', label: 'Terang', icon: Sun },
    { id: 'dark', label: 'Gelap', icon: Moon },
  ];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-10 pb-8">
      {/* Header */}
      <header className="space-y-1 border-b border-[#E5DDD0] pb-6 dark:border-[#2E2720]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#241E18] dark:text-[#F2ECE2]">
          Pengaturan
        </h1>
        <p className="text-sm text-[#6B5E50] dark:text-[#A89B8B]">
          Sesuaikan lokasi jadwal shalat Kemenag RI, durasi blokir tiap waktu, koreksi ihtiyat, dan tema tampilan.
        </p>
      </header>

      {/* Section 1: Location & Kemenag RI calculation */}
      <section aria-labelledby="location-heading" className="space-y-5">
        <div className="space-y-1">
          <h2
            id="location-heading"
            className="text-base font-semibold text-[#241E18] dark:text-[#F2ECE2]"
          >
            Lokasi & Parameter Perhitungan
          </h2>
          <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
            Standar Kemenag RI · Sudut Fajar 20° · Sudut Isya 18° · Sinkronisasi Aladhan API dengan fallback offline otomatis
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] p-5 sm:p-6 space-y-6 dark:border-[#332C24] dark:bg-[#211D18]">
          {/* Prayer schedule source selector */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                Sumber Jadwal Shalat
              </p>
              <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                Status aktif saat ini:{' '}
                <strong className="font-medium text-[#8C5A32] dark:text-[#C8935B]">
                  {scheduleSource === 'aladhan-kemenag'
                    ? 'Tersinkron Aladhan API (Kemenag RI)'
                    : 'Kalkulasi Offline Lokal (Kemenag RI)'}
                </strong>
              </p>
            </div>

            <div
              role="group"
              aria-label="Sumber jadwal shalat"
              className="inline-flex items-center gap-1 self-start sm:self-auto rounded-lg bg-[#EFE9DF] p-1 dark:bg-[#171411]"
            >
              {(
                [
                  { id: 'hybrid', label: 'Hybrid (Aladhan + Offline)' },
                  { id: 'offline', label: 'Offline Penuh' },
                ] as { id: PrayerSourceMode; label: string }[]
              ).map((opt) => {
                const isSelected = settings.prayerSource === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePrayerSource(opt.id)}
                    aria-pressed={isSelected}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                      isSelected
                        ? 'bg-[#FDFBF7] text-[#241E18] shadow-2xs dark:bg-[#2C261F] dark:text-[#F2ECE2]'
                        : 'text-[#6B5E50] hover:text-[#241E18] dark:text-[#A89B8B] dark:hover:text-[#F2ECE2]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          {/* Quick Indonesian city presets */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#6B5E50] dark:text-[#A89B8B]">
              Pilihan cepat kota di Indonesia
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {INDONESIA_CITIES.map((city) => {
                const isSelected = settings.location.cityId === city.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => {
                      onSelectCity(city);
                      setCoordSaved(false);
                      setCoordError(null);
                    }}
                    aria-pressed={isSelected}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:focus-visible:outline-[#C8935B] ${
                      isSelected
                        ? 'border-[#8C5A32] bg-[#F3E9DC] font-medium text-[#241E18] dark:border-[#C8935B] dark:bg-[#31271C] dark:text-[#F2ECE2]'
                        : 'border-[#E5DDD0] bg-[#F8F5EE] text-[#4C4136] hover:border-[#CBBBA6] hover:bg-[#F1EAE0] dark:border-[#332C24] dark:bg-[#1B1814] dark:text-[#C5B9AA] dark:hover:border-[#4A3F33] dark:hover:bg-[#26211B]'
                    }`}
                  >
                    <span className="truncate">{city.name}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[#8C5A32] dark:text-[#C8935B]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          {/* Interactive Leaflet OpenStreetMap Picker */}
          <LocationMapPicker
            latitude={settings.location.latitude}
            longitude={settings.location.longitude}
            cityName={settings.location.cityName}
            onSelectCoordinates={handleMapSelect}
          />

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          {/* Google Maps URL Extractor */}
          <form onSubmit={handleMapsUrlSubmit} className="space-y-3">
            <label
              htmlFor="google-maps-url-input"
              className="flex items-center gap-2 text-xs font-medium text-[#6B5E50] dark:text-[#A89B8B]"
            >
              <Link2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Tempel URL Google Maps (@lat,lng atau ?q=lat,lng)</span>
            </label>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="google-maps-url-input"
                type="url"
                value={mapsUrlInput}
                onChange={(e) => handleMapsUrlChange(e.target.value)}
                placeholder="https://www.google.com/maps/@-6.2846,106.8414,17z"
                className="h-10 flex-1 rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 text-sm text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2] dark:placeholder:text-[#6E6356] dark:focus:border-[#C8935B]"
              />
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-4 text-xs font-medium text-[#241E18] whitespace-nowrap transition-colors hover:bg-[#EFE8DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#F2ECE2] dark:hover:bg-[#2A241E]"
              >
                Ekstrak Lokasi
              </button>
            </div>

            {mapsUrlError && (
              <p
                role="alert"
                data-testid="gmaps-url-error"
                className="text-xs font-medium text-[#B9382C] dark:text-[#E57368]"
              >
                {mapsUrlError}
              </p>
            )}
            {mapsUrlStatus && (
              <p
                data-testid="gmaps-url-status"
                className="text-xs font-medium text-[#3A6B44] dark:text-[#7BBF88]"
              >
                {mapsUrlStatus}
              </p>
            )}
          </form>

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          {/* Manual Latitude / Longitude form */}
          <form onSubmit={handleCoordinateSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B5E50] dark:text-[#A89B8B]">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Input manual koordinat (Latitude / Longitude)</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="location-name-input"
                  className="block text-xs font-medium text-[#4C4136] dark:text-[#C5B9AA]"
                >
                  Label Lokasi
                </label>
                <input
                  id="location-name-input"
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Contoh: Rumah / Kantor"
                  className="h-10 w-full rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 text-sm text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2] dark:placeholder:text-[#6E6356] dark:focus:border-[#C8935B]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="latitude-input"
                  className="block text-xs font-medium text-[#4C4136] dark:text-[#C5B9AA]"
                >
                  Latitude (Lintang)
                </label>
                <input
                  id="latitude-input"
                  type="text"
                  inputMode="decimal"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  placeholder="-6.2846"
                  className="h-10 w-full rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 font-mono text-sm tabular-nums text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2] dark:placeholder:text-[#6E6356] dark:focus:border-[#C8935B]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="longitude-input"
                  className="block text-xs font-medium text-[#4C4136] dark:text-[#C5B9AA]"
                >
                  Longitude (Bujur)
                </label>
                <input
                  id="longitude-input"
                  type="text"
                  inputMode="decimal"
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  placeholder="106.8414"
                  className="h-10 w-full rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 font-mono text-sm tabular-nums text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2] dark:placeholder:text-[#6E6356] dark:focus:border-[#C8935B]"
                />
              </div>
            </div>

            {coordError && (
              <p
                role="alert"
                className="text-xs font-medium text-[#B9382C] dark:text-[#E57368]"
              >
                {coordError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#241E18] px-4 text-xs font-medium text-[#FDFBF7] whitespace-nowrap transition-colors duration-150 hover:bg-[#3A3128] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E]"
              >
                Terapkan Koordinat
              </button>
              {coordSaved && (
                <span className="text-xs font-medium text-[#3A6B44] dark:text-[#7BBF88]">
                  Koordinat tersimpan dan jadwal diperbarui.
                </span>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Section 2: Per-prayer customization */}
      <section aria-labelledby="prayer-custom-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2
              id="prayer-custom-heading"
              className="text-base font-semibold text-[#241E18] dark:text-[#F2ECE2]"
            >
              Kustomisasi Per Waktu Shalat
            </h2>
            <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
              Atur status blokir, durasi penguncian (default 15 menit), dan koreksi jadwal ihtiyat (+/- menit).
            </p>
          </div>

          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#DCD2C3] bg-[#FDFBF7] px-3 text-xs font-medium text-[#4C4136] whitespace-nowrap transition-colors duration-150 hover:bg-[#F1EAE0] dark:border-[#3A3229] dark:bg-[#211D18] dark:text-[#C5B9AA] dark:hover:bg-[#2B251F]"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] dark:border-[#332C24] dark:bg-[#211D18]">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#ECE4D8] text-xs font-medium text-[#6B5E50] dark:border-[#2E2720] dark:text-[#A89B8B]">
                <th className="px-5 py-3.5">Waktu Shalat</th>
                <th className="px-4 py-3.5">Jadwal</th>
                <th className="px-4 py-3.5">Durasi Blokir (mnt)</th>
                <th className="px-4 py-3.5">Ihtiyat (+/- mnt)</th>
                <th className="px-5 py-3.5 text-right">Aktif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE4D8] dark:divide-[#2D2720]">
              {PRAYER_ORDER.map((key) => {
                const cfg = settings.prayers[key];
                const label = PRAYER_LABELS[key];
                const computed = scheduleMap.get(key);

                return (
                  <tr
                    key={key}
                    className="transition-colors hover:bg-[#F8F4EC]/70 dark:hover:bg-[#26211B]/60"
                  >
                    <td className="px-5 py-3.5 text-sm font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                      {label}
                    </td>

                    <td className="px-4 py-3.5 font-mono text-sm font-medium tabular-nums text-[#8C5A32] dark:text-[#C8935B]">
                      {computed
                        ? formatClockTime(computed.time, timeZone)
                        : '--:--'}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Kurangi durasi blokir ${label}`}
                          onClick={() =>
                            onUpdatePrayer(key, {
                              durationMinutes: clampDurationMinutes(
                                cfg.durationMinutes - 1
                              ),
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#DCD2C3] bg-[#F6F2EB] text-[#4C4136] transition-colors hover:bg-[#EAE1D3] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#C5B9AA] dark:hover:bg-[#2A241E]"
                        >
                          <Minus aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          aria-label={`Durasi blokir ${label} dalam menit`}
                          value={cfg.durationMinutes}
                          onChange={(e) =>
                            onUpdatePrayer(key, {
                              durationMinutes: clampDurationMinutes(
                                Number(e.target.value)
                              ),
                            })
                          }
                          className="h-8 w-14 rounded-md border border-[#DCD2C3] bg-[#F8F5EE] text-center font-mono text-xs tabular-nums text-[#241E18] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2] dark:focus:border-[#C8935B]"
                        />
                        <button
                          type="button"
                          aria-label={`Tambah durasi blokir ${label}`}
                          onClick={() =>
                            onUpdatePrayer(key, {
                              durationMinutes: clampDurationMinutes(
                                cfg.durationMinutes + 1
                              ),
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#DCD2C3] bg-[#F6F2EB] text-[#4C4136] transition-colors hover:bg-[#EAE1D3] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#C5B9AA] dark:hover:bg-[#2A241E]"
                        >
                          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Kurangi koreksi ihtiyat ${label}`}
                          onClick={() =>
                            onUpdatePrayer(key, {
                              ihtiyatMinutes: clampIhtiyatMinutes(
                                cfg.ihtiyatMinutes - 1
                              ),
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#DCD2C3] bg-[#F6F2EB] text-[#4C4136] transition-colors hover:bg-[#EAE1D3] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#C5B9AA] dark:hover:bg-[#2A241E]"
                        >
                          <Minus aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={-30}
                          max={30}
                          aria-label={`Koreksi ihtiyat ${label} dalam menit`}
                          value={cfg.ihtiyatMinutes}
                          onChange={(e) =>
                            onUpdatePrayer(key, {
                              ihtiyatMinutes: clampIhtiyatMinutes(
                                Number(e.target.value)
                              ),
                            })
                          }
                          className="h-8 w-14 rounded-md border border-[#DCD2C3] bg-[#F8F5EE] text-center font-mono text-xs tabular-nums text-[#241E18] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2] dark:focus:border-[#C8935B]"
                        />
                        <button
                          type="button"
                          aria-label={`Tambah koreksi ihtiyat ${label}`}
                          onClick={() =>
                            onUpdatePrayer(key, {
                              ihtiyatMinutes: clampIhtiyatMinutes(
                                cfg.ihtiyatMinutes + 1
                              ),
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#DCD2C3] bg-[#F6F2EB] text-[#4C4136] transition-colors hover:bg-[#EAE1D3] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#C5B9AA] dark:hover:bg-[#2A241E]"
                        >
                          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                        <span className="ml-1 font-mono text-xs tabular-nums text-[#7C6E5F] dark:text-[#96897A]">
                          {formatIhtiyatLabel(cfg.ihtiyatMinutes)}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex justify-end">
                        <ToggleSwitch
                          checked={cfg.enabled}
                          onChange={(enabled) =>
                            onUpdatePrayer(key, { enabled })
                          }
                          ariaLabel={`Blokir otomatis waktu ${label}`}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Security-First Process Guard & Banking Protection */}
      <section aria-labelledby="process-guard-heading" className="space-y-4">
        <div className="space-y-0.5">
          <h2
            id="process-guard-heading"
            className="text-base font-semibold text-[#241E18] dark:text-[#F2ECE2]"
          >
            Keamanan Proses & Perlindungan Perbankan (Process Guard)
          </h2>
          <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
            Menutup aplikasi pengalih perhatian (media sosial/game) saat waktu shalat tiba dengan mekanisme Default-Deny dan Whitelist Perbankan permanen.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] p-5 sm:p-6 space-y-6 dark:border-[#332C24] dark:bg-[#211D18]">
          {/* Master & Dry-Run toggles */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E8E0D3] bg-[#F8F5EE] px-4 py-3 dark:border-[#332C24] dark:bg-[#1B1814]">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                  Aktifkan Auto-Close Distraksi
                </p>
                <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                  Jalankan penutupan proses saat layar shalat aktif.
                </p>
              </div>
              <ToggleSwitch
                checked={settings.processGuard.enabled}
                onChange={(enabled) => onUpdateProcessGuard({ enabled })}
                ariaLabel="Aktifkan Auto-Close Distraksi"
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E8E0D3] bg-[#F8F5EE] px-4 py-3 dark:border-[#332C24] dark:bg-[#1B1814]">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                  Mode Simulasi (Dry-Run)
                </p>
                <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                  Hanya memindai & mencatat target tanpa menutup proses.
                </p>
              </div>
              <ToggleSwitch
                checked={settings.processGuard.dryRun}
                onChange={(dryRun) => onUpdateProcessGuard({ dryRun })}
                ariaLabel="Aktifkan Mode Simulasi Dry-Run"
              />
            </div>
          </div>

          {/* Dry-Run Process Audit */}
          <div className="space-y-3 rounded-xl border border-[#E5DDD0] bg-[#F8F5EE]/70 p-4 dark:border-[#2E2720] dark:bg-[#191613]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                  Audit Proses Berjalan (Simulasi Aman)
                </p>
                <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                  Memverifikasi proses aktif saat ini terhadap Whitelist Perbankan & Blacklist tanpa mengirim sinyal terminasi.
                </p>
              </div>
              <button
                type="button"
                disabled={isScanningProcesses}
                onClick={onRunDryRunScan}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#241E18] px-4 text-xs font-medium text-[#FDFBF7] whitespace-nowrap transition-colors hover:bg-[#3A3128] disabled:opacity-60 dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E]"
              >
                <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                <span>
                  {isScanningProcesses
                    ? 'Memindai...'
                    : 'Audit Proses (Dry-Run)'}
                </span>
              </button>
            </div>

            {lastGuardReport && (
              <div
                data-testid="process-guard-report"
                className="space-y-2 border-t border-[#E5DDD0] pt-3 text-xs dark:border-[#2E2720]"
              >
                <p className="font-mono text-[11px] tabular-nums text-[#6B5E50] dark:text-[#A89B8B]">
                  Dipindai: {lastGuardReport.scannedCount} proses · Target
                  distraksi: {lastGuardReport.closed.length} · Dilindungi
                  dilewati: {lastGuardReport.protectedSkipped.length} · Gagal:{' '}
                  {lastGuardReport.failed.length}
                </p>

                {lastGuardReport.closed.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-medium text-[#8C5A32] dark:text-[#C8935B]">
                      Target Distraksi Terdeteksi:
                    </p>
                    <ul className="space-y-1">
                      {lastGuardReport.closed.map((entry) => (
                        <li
                          key={`${entry.pid}-${entry.status}`}
                          className="flex items-center justify-between gap-2 rounded-md bg-[#FDFBF7] px-2.5 py-1.5 font-mono text-[11px] dark:bg-[#211D18]"
                        >
                          <span className="truncate text-[#241E18] dark:text-[#F2ECE2]">
                            {entry.name} (PID {entry.pid})
                          </span>
                          <span className="shrink-0 text-[#8C5A32] dark:text-[#C8935B]">
                            {entry.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {lastGuardReport.protectedSkipped.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-medium text-[#3A6B44] dark:text-[#7BBF88]">
                      Aplikasi Kritis & Perbankan Dilewati (Aman):
                    </p>
                    <ul className="space-y-1">
                      {lastGuardReport.protectedSkipped
                        .slice(0, 8)
                        .map((entry) => (
                          <li
                            key={`${entry.pid}-${entry.category}`}
                            className="flex items-center justify-between gap-2 rounded-md bg-[#EDF5EE]/70 px-2.5 py-1.5 font-mono text-[11px] dark:bg-[#1C2A1F]/70"
                          >
                            <span className="truncate text-[#241E18] dark:text-[#F2ECE2]">
                              {entry.name} (PID {entry.pid})
                            </span>
                            <span className="shrink-0 text-[#3A6B44] dark:text-[#7BBF88]">
                              {entry.category}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          {/* Distraction Blacklist */}
          <div className="space-y-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                Daftar Aplikasi Pengalih Perhatian (Blacklist)
              </p>
              <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                Hanya proses yang cocok persis dengan executable atau Bundle ID aktif di bawah ini yang dapat ditutup (kebijakan Default-Deny).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {settings.processGuard.blacklist.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E0D3] bg-[#F8F5EE] px-3.5 py-2.5 dark:border-[#332C24] dark:bg-[#1B1814]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                        {rule.name}
                      </span>
                      <span className="shrink-0 rounded bg-[#ECE4D8] px-1.5 py-0.5 text-[10px] text-[#5F5347] dark:bg-[#2B241D] dark:text-[#B5A898]">
                        {DISTRACTION_CATEGORY_LABELS[rule.category]}
                      </span>
                    </div>
                    <p className="truncate font-mono text-[11px] text-[#7C6E5F] dark:text-[#96897A]">
                      {[...rule.executables, ...rule.bundleIds].join(', ')}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {rule.category === 'custom' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomBlacklist(rule.id)}
                        aria-label={`Hapus ${rule.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#857666] hover:bg-[#EAE1D3] hover:text-[#B9382C] dark:hover:bg-[#2A241E]"
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <ToggleSwitch
                      checked={rule.enabled}
                      onChange={(enabled) =>
                        handleToggleBlacklistRule(rule.id, enabled)
                      }
                      ariaLabel={`Aktifkan blokir proses untuk ${rule.name}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddCustomBlacklist}
              className="flex flex-col gap-2 pt-1 sm:flex-row"
            >
              <input
                type="text"
                value={newDistractionName}
                onChange={(e) => setNewDistractionName(e.target.value)}
                placeholder="Nama aplikasi (mis. Reddit Desktop)"
                className="h-9 flex-1 rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 text-xs text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2]"
              />
              <input
                type="text"
                value={newDistractionExe}
                onChange={(e) => setNewDistractionExe(e.target.value)}
                placeholder="Executable / Bundle ID (mis. reddit.exe)"
                className="h-9 flex-1 rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 font-mono text-xs text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2]"
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3.5 text-xs font-medium text-[#241E18] hover:bg-[#EFE8DC] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#F2ECE2] dark:hover:bg-[#2A241E]"
              >
                Tambah ke Blacklist
              </button>
            </form>

            {blacklistAddError && (
              <p
                role="alert"
                className="flex items-start gap-1.5 text-xs font-medium text-[#B9382C] dark:text-[#E57368]"
              >
                <ShieldAlert
                  aria-hidden="true"
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                />
                <span>{blacklistAddError}</span>
              </p>
            )}
          </div>

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          {/* Immutable Protected Whitelist + Custom Whitelist */}
          <div className="space-y-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Lock
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#3A6B44] dark:text-[#7BBF88]"
                />
                <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                  Perlindungan Permanen (Immutable Whitelist) & Whitelist Kustom
                </p>
              </div>
              <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                Kategori berikut dikunci langsung di kernel aplikasi Rust dan tidak dapat dinonaktifkan.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {IMMUTABLE_PROTECTED_GROUPS.map((group) => (
                <div
                  key={group.id}
                  className="rounded-xl border border-[#C9DEC9] bg-[#EDF5EE]/50 p-3.5 dark:border-[#2F4E35] dark:bg-[#1C2A1F]/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                      {group.label}
                    </p>
                    <span className="shrink-0 rounded bg-[#D8ECD9] px-1.5 py-0.5 text-[10px] font-medium text-[#2E5836] dark:bg-[#273E2B] dark:text-[#8CCF98]">
                      Terkunci
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#4F5D51] dark:text-[#A3B6A5]">
                    {group.description}
                  </p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddCustomWhitelist}
              className="flex flex-col gap-2 pt-1 sm:flex-row"
            >
              <input
                type="text"
                value={newWhitelistInput}
                onChange={(e) => setNewWhitelistInput(e.target.value)}
                placeholder="Tambah Whitelist Kustom (mis. slack.exe atau com.tinyspeck.slackmacgap)"
                className="h-9 flex-1 rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 font-mono text-xs text-[#241E18] placeholder:text-[#9A8D7F] focus:border-[#8C5A32] focus:outline-none dark:border-[#3A3229] dark:bg-[#171411] dark:text-[#F2ECE2]"
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3.5 text-xs font-medium text-[#241E18] hover:bg-[#EFE8DC] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#F2ECE2] dark:hover:bg-[#2A241E]"
              >
                Tambah ke Whitelist
              </button>
            </form>

            {settings.processGuard.customWhitelist.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {settings.processGuard.customWhitelist.map((entry) => (
                  <span
                    key={entry}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9DEC9] bg-[#EDF5EE] px-2.5 py-1 font-mono text-[11px] text-[#2E5836] dark:border-[#2F4E35] dark:bg-[#1C2A1F] dark:text-[#8CCF98]"
                  >
                    <span>{entry}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomWhitelist(entry)}
                      aria-label={`Hapus ${entry} dari whitelist`}
                      className="hover:text-[#B9382C]"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 4: Theme & Desktop Behavior */}
      <section aria-labelledby="appearance-heading" className="space-y-4">
        <div className="space-y-0.5">
          <h2
            id="appearance-heading"
            className="text-base font-semibold text-[#241E18] dark:text-[#F2ECE2]"
          >
            Tampilan & Perilaku Windows
          </h2>
          <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
            Secara bawaan tampilan mengikuti tema terang/gelap sistem Windows Anda secara otomatis.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] p-5 sm:p-6 space-y-5 dark:border-[#332C24] dark:bg-[#211D18]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                Mode Warna
              </p>
              <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                Pilih tema hangat terang, gelap lembut, atau otomatis mengikuti Windows.
              </p>
            </div>

            <div
              role="group"
              aria-label="Pilihan mode warna"
              className="inline-flex items-center gap-1 self-start sm:self-auto rounded-lg bg-[#EFE9DF] p-1 dark:bg-[#171411]"
            >
              {themeOptions.map((option) => {
                const Icon = option.icon;
                const isSelected = settings.theme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onChangeTheme(option.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                      isSelected
                        ? 'bg-[#FDFBF7] text-[#241E18] shadow-2xs dark:bg-[#2C261F] dark:text-[#F2ECE2]'
                        : 'text-[#6B5E50] hover:text-[#241E18] dark:text-[#A89B8B] dark:hover:text-[#F2ECE2]'
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-[#ECE4D8] dark:border-[#2E2720]" />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs leading-relaxed text-[#6B5E50] dark:text-[#A89B8B]">
            <div className="space-y-1">
              <p className="font-medium text-[#241E18] dark:text-[#E7DFD3]">
                Kunci Layar Total (1 Menit Sebelum Azan)
              </p>
              <p>
                Pada aplikasi desktop Windows, layar otomatis tampil penuh di atas semua jendela dan tombol tutup (Alt+F4) dinonaktifkan hingga durasi berakhir atau melalui Akses Darurat.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-[#241E18] dark:text-[#E7DFD3]">
                Berjalan di System Tray
              </p>
              <p>
                Saat tidak terkunci, menekan tombol silang (X) menyembunyikan jendela ke System Tray Windows agar jadwal shalat tetap terpantau. Klik kanan ikon tray untuk membuka kembali atau keluar.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: About & Automatic Updates */}
      <section aria-labelledby="about-updates-heading" className="space-y-4">
        <div className="space-y-0.5">
          <h2
            id="about-updates-heading"
            className="text-base font-semibold text-[#241E18] dark:text-[#F2ECE2]"
          >
            Tentang & Pembaruan
          </h2>
          <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
            Periksa rilis terbaru ShalatGuard Desktop melalui GitHub Releases.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5DDD0] bg-[#FDFBF7] p-5 sm:p-6 space-y-4 dark:border-[#332C24] dark:bg-[#211D18]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <p className="text-sm font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                  ShalatGuard Desktop
                </p>
                <span
                  data-testid="app-version-label"
                  className="font-mono text-xs font-medium tabular-nums text-[#8C5A32] dark:text-[#C8935B]"
                >
                  v{appVersion}
                </span>
              </div>
              <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                Sumber rilis: {GITHUB_REPO}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={updateState.status === 'checking'}
                onClick={onCheckUpdates}
                className="cursor-pointer inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#241E18] px-4 text-xs font-medium text-[#FDFBF7] whitespace-nowrap transition-colors duration-150 hover:bg-[#3A3128] disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E]"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${
                    updateState.status === 'checking' ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {updateState.status === 'checking'
                    ? 'Memeriksa...'
                    : 'Cek Pembaruan'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenExternalUrl(
                    GITHUB_RELEASES_PAGE_URL,
                    'Membuka halaman rilis di browser...'
                  )
                }
                className="pointer-events-auto cursor-pointer inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#DCD2C3] bg-[#F8F5EE] px-3 text-xs font-medium text-[#4C4136] whitespace-nowrap transition-colors hover:bg-[#EFE8DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:border-[#3A3229] dark:bg-[#191613] dark:text-[#C5B9AA] dark:hover:bg-[#2A241E]"
              >
                <span>Halaman Rilis</span>
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {(updateState.status !== 'idle' || updateFeedback) && (
            <div
              aria-live="polite"
              data-testid="update-status-panel"
              className="space-y-2 border-t border-[#ECE4D8] pt-4 dark:border-[#2E2720]"
            >
              {updateState.status === 'checking' && (
                <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                  Menghubungi GitHub Releases untuk memeriksa versi terbaru...
                </p>
              )}

              {updateState.status === 'up-to-date' && (
                <p className="text-xs font-medium text-[#3A6B44] dark:text-[#7BBF88]">
                  Aplikasi sudah menggunakan versi terbaru (v{appVersion}).
                </p>
              )}

              {updateState.status === 'error' && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#B9382C] dark:text-[#E57368]"
                >
                  {updateState.message}
                </p>
              )}

              {updateState.status === 'available' && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#241E18] dark:text-[#F2ECE2]">
                      Versi baru tersedia: v{updateState.update.latestVersion}
                    </p>
                    <p className="text-xs leading-relaxed text-[#6B5E50] dark:text-[#A89B8B]">
                      {updateState.update.releaseNotes}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExternalUrl(
                        updateState.update.downloadUrl,
                        'Membuka unduhan di browser...'
                      )
                    }
                    className="pointer-events-auto cursor-pointer inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start sm:self-center rounded-lg bg-[#8C5A32] px-3.5 text-xs font-medium text-[#FDFBF7] whitespace-nowrap transition-colors hover:bg-[#764B28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E]"
                  >
                    <Download aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Update Sekarang</span>
                  </button>
                </div>
              )}

              {updateFeedback && (
                <p
                  data-testid="settings-update-feedback"
                  className="text-xs font-medium text-[#8C5A32] dark:text-[#C8935B]"
                >
                  {updateFeedback}
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
