import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Link2,
  MapPin,
  Minus,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type {
  AppSettings,
  CityPreset,
  PrayerKey,
  PrayerScheduleSource,
  PrayerSourceMode,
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
  formatBytesToMb,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO,
  type UpdateCheckState,
  type UpdateInfo,
  type UpdateInstallState,
} from '../utils/updater';
import { LocationMapPicker } from './LocationMapPicker';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsViewProps {
  settings: AppSettings;
  schedule: ScheduledPrayer[];
  scheduleSource: PrayerScheduleSource;
  appVersion: string;
  updateState: UpdateCheckState;
  updateInstallState: UpdateInstallState;
  updateFeedback: string | null;
  onCheckUpdates: () => void;
  onInstallUpdate: (update: UpdateInfo) => void;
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
  autostartEnabled: boolean;
  onToggleAutostart: (enabled: boolean) => void;
  onResetDefaults: () => void;
}

export function SettingsView({
  settings,
  schedule,
  scheduleSource,
  appVersion,
  updateState,
  updateInstallState,
  updateFeedback,
  onCheckUpdates,
  onInstallUpdate,
  onOpenExternalUrl,
  onSelectCity,
  onSaveManualLocation,
  onUpdatePrayer,
  onChangeTheme,
  onChangePrayerSource,
  autostartEnabled,
  onToggleAutostart,
  onResetDefaults,
}: SettingsViewProps) {
  const isInstallingUpdate =
    updateInstallState.status === 'downloading' ||
    updateInstallState.status === 'verifying' ||
    updateInstallState.status === 'installing';
  const [latInput, setLatInput] = useState(String(settings.location.latitude));
  const [lngInput, setLngInput] = useState(String(settings.location.longitude));
  const [labelInput, setLabelInput] = useState(settings.location.cityName);
  const [coordError, setCoordError] = useState<string | null>(null);
  const [coordSaved, setCoordSaved] = useState(false);

  const [mapsUrlInput, setMapsUrlInput] = useState('');
  const [mapsUrlError, setMapsUrlError] = useState<string | null>(null);
  const [mapsUrlStatus, setMapsUrlStatus] = useState<string | null>(null);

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

      {/* Section 3: Theme & Desktop Behavior */}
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

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[#241E18] dark:text-[#F2ECE2]">
                Jalankan Otomatis saat Windows Menyala
              </p>
              <p className="text-xs text-[#6B5E50] dark:text-[#A89B8B]">
                Memulai ShalatGuard di latar belakang (System Tray) saat login agar jadwal shalat langsung terpantau setelah laptop dinyalakan.
              </p>
            </div>
            <ToggleSwitch
              checked={autostartEnabled}
              onChange={onToggleAutostart}
              ariaLabel="Jalankan Otomatis saat Windows Menyala"
            />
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
                <div className="space-y-3">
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
                      disabled={isInstallingUpdate}
                      onClick={() => onInstallUpdate(updateState.update)}
                      className="pointer-events-auto cursor-pointer inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start sm:self-center rounded-lg bg-[#8C5A32] px-3.5 text-xs font-medium text-[#FDFBF7] whitespace-nowrap transition-colors hover:bg-[#764B28] disabled:cursor-wait disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:bg-[#C8935B] dark:text-[#171411] dark:hover:bg-[#D5A36E]"
                    >
                      {isInstallingUpdate ? (
                        <RefreshCw
                          aria-hidden="true"
                          className="h-3.5 w-3.5 animate-spin"
                        />
                      ) : (
                        <Download aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isInstallingUpdate
                          ? updateInstallState.status === 'verifying'
                            ? 'Memverifikasi...'
                            : updateInstallState.status === 'installing'
                              ? 'Memasang...'
                              : `Mengunduh ${updateInstallState.percent ?? 0}%`
                          : updateInstallState.status === 'error'
                            ? 'Coba Lagi'
                            : 'Update Sekarang'}
                      </span>
                    </button>
                  </div>

                  {isInstallingUpdate && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5DDD0] dark:bg-[#332C24]">
                        <div
                          className="h-full rounded-full bg-[#8C5A32] transition-all duration-150 dark:bg-[#C8935B]"
                          style={{
                            width: `${updateInstallState.percent ?? 100}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#6B5E50] dark:text-[#A89B8B]">
                        <span>{updateInstallState.message}</span>
                        {updateInstallState.totalBytes !== null && (
                          <span className="font-mono tabular-nums">
                            {formatBytesToMb(updateInstallState.downloadedBytes)}{' '}
                            / {formatBytesToMb(updateInstallState.totalBytes)}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {updateInstallState.status === 'error' && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[#B9382C] dark:text-[#E57368]"
                    >
                      {updateInstallState.message}
                    </p>
                  )}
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
