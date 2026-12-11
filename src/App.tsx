import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HomeView } from './components/HomeView';
import { LockScreen } from './components/LockScreen';
import { SettingsView } from './components/SettingsView';
import { Sidebar, type MainTab } from './components/Sidebar';
import type {
  AppSettings,
  CityPreset,
  DailyPrayerOverrides,
  LockSession,
  PrayerKey,
  PrayerScheduleSource,
  PrayerSourceMode,
  ThemeMode,
} from './types/prayer';
import {
  buildCivilDateKey,
  calculateDailySchedule,
  collectUpcomingLockWindows,
  createDefaultSettings,
  EMERGENCY_COOLDOWN_MS,
  findActiveLockWindow,
  findNextPrayer,
  getCivilDateParts,
  PRAYER_REMINDERS,
  resolveLocationTimeZone,
} from './utils/prayerEngine';
import { fetchAladhanKemenagTimings } from './utils/prayerApi';
import {
  loadCooldownUntilMs,
  loadSettings,
  saveCooldownUntilMs,
  saveSettings,
} from './utils/storage';
import { Lock } from 'lucide-react';
import {
  getOverlayContext,
  invokeDownloadAndInstallUpdate,
  invokeGetAutostartEnabled,
  invokeLockScreen,
  invokeSetAutostartEnabled,
  invokeSyncLockSchedule,
  invokeUnlockScreen,
  isTauriRuntime,
  listenPrayerLockTriggered,
  listenUpdateDownloadProgress,
  openExternalUrl,
} from './utils/tauriBridge';
import {
  FALLBACK_APP_VERSION,
  fetchLatestReleaseUpdate,
  resolveCurrentAppVersion,
  type UpdateCheckState,
  type UpdateInfo,
  type UpdateInstallState,
} from './utils/updater';

export default function App() {
  const overlayContext = getOverlayContext();
  if (overlayContext) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 flex flex-col items-center justify-center bg-[#14110E] px-8 text-center text-[#F3EDE3] select-none"
      >
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3B3228] bg-[#1F1A15] text-[#C8935B]">
          <Lock aria-hidden="true" className="h-6 w-6 stroke-[1.6]" />
        </div>
        <p className="text-sm font-medium text-[#C8935B]">
          Saatnya Menunaikan Shalat
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[#F6F1E9]">
          Waktu {overlayContext.prayerLabel}
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[#A89B8B]">
          Layar ini dikunci selama sesi ibadah. Gunakan layar utama untuk melihat hitung mundur atau Akses Darurat.
        </p>
      </div>
    );
  }

  return <MainApp />;
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [now, setNow] = useState<Date>(() => new Date());
  const [activeLock, setActiveLock] = useState<LockSession | null>(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number | null>(() =>
    loadCooldownUntilMs()
  );
  const [appVersion, setAppVersion] = useState<string>(FALLBACK_APP_VERSION);
  const [updateState, setUpdateState] = useState<UpdateCheckState>({
    status: 'idle',
  });
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(
    null
  );
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);
  const [updateInstallState, setUpdateInstallState] =
    useState<UpdateInstallState>({ status: 'idle' });
  const [autostartEnabled, setAutostartEnabled] = useState<boolean>(false);
  const [prayerOverrides, setPrayerOverrides] =
    useState<DailyPrayerOverrides | null>(null);

  const completedWindowsRef = useRef<Set<string>>(new Set());
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Subscribe to native Rust download/verification/install progress events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    void listenUpdateDownloadProgress((payload) => {
      if (!active) return;
      if (payload.stage === 'error') {
        setUpdateInstallState({ status: 'error', message: payload.message });
      } else {
        setUpdateInstallState({
          status: payload.stage,
          downloadedBytes: payload.downloadedBytes,
          totalBytes: payload.totalBytes,
          percent: payload.percent,
          message: payload.message,
        });
      }
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      if (unlisten) {
        unlisten();
      }
    };
  }, []);

  // Resolve installed app version, autostart status, and silently check GitHub Releases on launch
  useEffect(() => {
    let cancelled = false;

    async function runSilentUpdateCheck() {
      const [version, autostart] = await Promise.all([
        resolveCurrentAppVersion(),
        invokeGetAutostartEnabled(),
      ]);
      if (cancelled) return;
      setAppVersion(version);
      setAutostartEnabled(autostart);

      const result = await fetchLatestReleaseUpdate(version);
      if (cancelled) return;
      if (result.status === 'available' || result.status === 'up-to-date') {
        setUpdateState(result);
      }
    }

    void runSilentUpdateCheck();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync Auto Dark / Light Mode with Windows/OS prefers-color-scheme
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const shouldUseDark =
        settings.theme === 'dark' ||
        (settings.theme === 'system' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', shouldUseDark);
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // Persist settings to localStorage
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Persist emergency cooldown timestamp
  useEffect(() => {
    saveCooldownUntilMs(cooldownUntilMs);
  }, [cooldownUntilMs]);

  // 1-second master clock tick + immediate resync when monitor wakes from sleep
  useEffect(() => {
    const syncNow = () => setNow(new Date());
    const id = window.setInterval(syncNow, 1000);
    const handleVisibility = () => {
      if (!document.hidden) {
        syncNow();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncNow);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncNow);
    };
  }, []);

  // Subscribe to native Rust background prayer lock trigger (fires even when hidden in System Tray)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    void listenPrayerLockTriggered((payload) => {
      if (!active) return;
      const key = payload.prayerKey as PrayerKey;
      setNow(new Date());
      setActiveLock((prev) => {
        if (prev && !prev.isTest) {
          return prev;
        }
        return {
          windowId: payload.windowId,
          prayerKey: key,
          prayerLabel: payload.prayerLabel,
          isTest: false,
          startedAtMs: payload.startedAtMs,
          endsAtMs: payload.endsAtMs,
          totalDurationMs: Math.max(1_000, payload.endsAtMs - payload.startedAtMs),
          reminderText: PRAYER_REMINDERS[key] ?? PRAYER_REMINDERS.dhuhr,
        };
      });
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      if (unlisten) {
        unlisten();
      }
    };
  }, []);

  // Sync daily prayer times with Aladhan API (Kemenag RI method=20) when hybrid mode is active
  const { timeZone: locationTimeZone } = resolveLocationTimeZone(
    settings.location
  );
  const civilParts = getCivilDateParts(now, locationTimeZone);
  const currentCivilDateKey = buildCivilDateKey(
    civilParts.year,
    civilParts.month,
    civilParts.day
  );

  useEffect(() => {
    if (settings.prayerSource === 'offline') {
      setPrayerOverrides(null);
      return;
    }

    let cancelled = false;
    void fetchAladhanKemenagTimings(now, settings).then((result) => {
      if (!cancelled) {
        setPrayerOverrides(result);
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings.prayerSource,
    settings.location.latitude,
    settings.location.longitude,
    currentCivilDateKey,
  ]);

  const scheduleSource: PrayerScheduleSource =
    settings.prayerSource === 'hybrid' &&
    prayerOverrides?.dateKey === currentCivilDateKey
      ? 'aladhan-kemenag'
      : 'offline-kemenag';

  // Keep native Rust background scheduler synchronized with current prayer windows, cooldown, and completed sessions
  useEffect(() => {
    const windows = collectUpcomingLockWindows(
      now,
      settings,
      prayerOverrides
    ).map(({ windowId, prayer }) => ({
      windowId,
      prayerKey: prayer.key,
      prayerLabel: prayer.label,
      lockTriggerMs: prayer.lockTriggerTime.getTime(),
      lockEndMs: prayer.lockEndTime.getTime(),
      enabled: prayer.enabled,
    }));

    void invokeSyncLockSchedule({
      windows,
      cooldownUntilMs,
      completedWindowIds: Array.from(completedWindowsRef.current),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings,
    prayerOverrides,
    cooldownUntilMs,
    currentCivilDateKey,
    activeLock,
  ]);

  // Recompute daily prayer schedule and next prayer
  const minuteBucket = Math.floor(now.getTime() / 60_000);
  const schedule = useMemo(() => {
    return calculateDailySchedule(now, settings, prayerOverrides);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minuteBucket, settings, prayerOverrides]);

  const nextPrayer = useMemo(
    () => findNextPrayer(now, settings, prayerOverrides),
    [now, settings, prayerOverrides]
  );

  // Clear expired emergency cooldown
  const nowMs = now.getTime();
  const cooldownRemainingMs =
    cooldownUntilMs !== null ? Math.max(0, cooldownUntilMs - nowMs) : 0;

  useEffect(() => {
    if (cooldownUntilMs !== null && nowMs >= cooldownUntilMs) {
      setCooldownUntilMs(null);
    }
  }, [cooldownUntilMs, nowMs]);

  // Monitor automatic pre-prayer lock trigger (1 minute before enabled prayer)
  // and automatic unlock when duration finishes.
  useEffect(() => {
    if (activeLock) {
      if (nowMs >= activeLock.endsAtMs) {
        if (!activeLock.isTest) {
          completedWindowsRef.current.add(activeLock.windowId);
        }
        setActiveLock(null);
        void invokeUnlockScreen();
      }
      return;
    }

    const match = findActiveLockWindow(
      now,
      settings,
      cooldownUntilMs,
      completedWindowsRef.current,
      prayerOverrides
    );

    if (match) {
      const { prayer, windowId } = match;
      const startedAtMs = prayer.lockTriggerTime.getTime();
      const endsAtMs = prayer.lockEndTime.getTime();
      setActiveLock({
        windowId,
        prayerKey: prayer.key,
        prayerLabel: prayer.label,
        isTest: false,
        startedAtMs,
        endsAtMs,
        totalDurationMs: Math.max(1_000, endsAtMs - startedAtMs),
        reminderText: PRAYER_REMINDERS[prayer.key],
      });
      void invokeLockScreen(prayer.label);
    }
  }, [activeLock, cooldownUntilMs, now, nowMs, prayerOverrides, settings]);

  const handleTogglePrayer = useCallback((key: PrayerKey, enabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      prayers: {
        ...prev.prayers,
        [key]: {
          ...prev.prayers[key],
          enabled,
        },
      },
    }));
  }, []);

  const handleUpdatePrayer = useCallback(
    (
      key: PrayerKey,
      patch: Partial<{
        enabled: boolean;
        durationMinutes: number;
        ihtiyatMinutes: number;
      }>
    ) => {
      setSettings((prev) => ({
        ...prev,
        prayers: {
          ...prev.prayers,
          [key]: {
            ...prev.prayers[key],
            ...patch,
          },
        },
      }));
    },
    []
  );

  const handleSelectCity = useCallback((city: CityPreset) => {
    setSettings((prev) => ({
      ...prev,
      location: {
        cityId: city.id,
        cityName: city.name,
        latitude: city.latitude,
        longitude: city.longitude,
      },
    }));
  }, []);

  const handleSaveManualLocation = useCallback(
    (cityName: string, latitude: number, longitude: number) => {
      setSettings((prev) => ({
        ...prev,
        location: {
          cityId: 'custom',
          cityName,
          latitude,
          longitude,
        },
      }));
    },
    []
  );

  const handleChangeTheme = useCallback((theme: ThemeMode) => {
    setSettings((prev) => ({ ...prev, theme }));
  }, []);

  const handleChangePrayerSource = useCallback(
    (prayerSource: PrayerSourceMode) => {
      setSettings((prev) => ({ ...prev, prayerSource }));
    },
    []
  );

  const handleToggleAutostart = useCallback((enabled: boolean) => {
    void invokeSetAutostartEnabled(enabled)
      .then((actual) => setAutostartEnabled(actual))
      .catch(() => {
        // Keep current state if OS registry update fails
      });
  }, []);

  const handleResetDefaults = useCallback(() => {
    setSettings(createDefaultSettings());
  }, []);

  const handleTestLockScreen = useCallback(() => {
    const targetPrayer = nextPrayer.prayer;
    const durationMs = targetPrayer.durationMinutes * 60_000;
    const startDate = new Date();
    const startMs = startDate.getTime();

    setNow(startDate);
    setActiveLock({
      windowId: `test:${startMs}`,
      prayerKey: targetPrayer.key,
      prayerLabel: targetPrayer.label,
      isTest: true,
      startedAtMs: startMs,
      endsAtMs: startMs + durationMs,
      totalDurationMs: durationMs,
      reminderText: PRAYER_REMINDERS[targetPrayer.key],
    });
    void invokeLockScreen(targetPrayer.label);
  }, [nextPrayer.prayer]);

  const handleEmergencyUnlock = useCallback(() => {
    setActiveLock(null);
    setCooldownUntilMs(Date.now() + EMERGENCY_COOLDOWN_MS);
    void invokeUnlockScreen();
  }, []);

  const handleClearCooldown = useCallback(() => {
    setCooldownUntilMs(null);
  }, []);

  const handleManualUpdateCheck = useCallback(async () => {
    setUpdateState({ status: 'checking' });
    const version = await resolveCurrentAppVersion();
    setAppVersion(version);
    const result = await fetchLatestReleaseUpdate(version);
    setUpdateState(result);
    if (result.status === 'available') {
      setDismissedUpdateTag(null);
    }
  }, []);

  const availableUpdate =
    updateState.status === 'available' &&
    updateState.update.tagName !== dismissedUpdateTag
      ? updateState.update
      : null;

  const handleDismissUpdate = useCallback(() => {
    if (updateState.status === 'available') {
      setDismissedUpdateTag(updateState.update.tagName);
    }
  }, [updateState]);

  const handleOpenExternalUrl = useCallback(
    (url: string, feedbackMessage?: string) => {
      if (feedbackMessage) {
        setUpdateFeedback(feedbackMessage);
        if (feedbackTimerRef.current !== null) {
          window.clearTimeout(feedbackTimerRef.current);
        }
        feedbackTimerRef.current = window.setTimeout(() => {
          setUpdateFeedback(null);
          feedbackTimerRef.current = null;
        }, 4000);
      }
      void openExternalUrl(url);
    },
    []
  );

  const handleInstallUpdate = useCallback(
    async (update: UpdateInfo) => {
      if (
        isTauriRuntime() &&
        update.isInstallerAsset &&
        update.downloadUrl.toLowerCase().endsWith('.exe')
      ) {
        setUpdateInstallState({
          status: 'downloading',
          downloadedBytes: 0,
          totalBytes: null,
          percent: 0,
          message: 'Menghubungkan ke server pembaruan...',
        });
        try {
          await invokeDownloadAndInstallUpdate({
            downloadUrl: update.downloadUrl,
            assetName: update.assetName,
            checksumUrl: update.checksumUrl,
          });
        } catch (err) {
          const msg =
            typeof err === 'string'
              ? err
              : err instanceof Error
                ? err.message
                : 'Gagal mengunduh atau memasang pembaruan.';
          setUpdateInstallState({ status: 'error', message: msg });
        }
        return;
      }

      handleOpenExternalUrl(
        update.downloadUrl,
        'Membuka unduhan di browser...'
      );
    },
    [handleOpenExternalUrl]
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row bg-[#F6F2EB] text-[#241E18] dark:bg-[#171411] dark:text-[#F2ECE2]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        location={settings.location}
        scheduleSource={scheduleSource}
        autostartEnabled={autostartEnabled}
      />

      <main className="flex-1 overflow-y-auto px-5 py-7 sm:px-8 sm:py-9 lg:px-12">
        {activeTab === 'home' ? (
          <HomeView
            now={now}
            location={settings.location}
            schedule={schedule}
            nextPrayer={nextPrayer}
            scheduleSource={scheduleSource}
            cooldownRemainingMs={cooldownRemainingMs}
            availableUpdate={availableUpdate}
            updateInstallState={updateInstallState}
            updateFeedback={updateFeedback}
            onInstallUpdate={(u) => void handleInstallUpdate(u)}
            onOpenExternalUrl={handleOpenExternalUrl}
            onDismissUpdate={handleDismissUpdate}
            onTogglePrayer={handleTogglePrayer}
            onTestLockScreen={handleTestLockScreen}
            onClearCooldown={handleClearCooldown}
          />
        ) : (
          <SettingsView
            settings={settings}
            schedule={schedule}
            scheduleSource={scheduleSource}
            appVersion={appVersion}
            updateState={updateState}
            updateInstallState={updateInstallState}
            updateFeedback={updateFeedback}
            onCheckUpdates={() => void handleManualUpdateCheck()}
            onInstallUpdate={(u) => void handleInstallUpdate(u)}
            onOpenExternalUrl={handleOpenExternalUrl}
            onSelectCity={handleSelectCity}
            onSaveManualLocation={handleSaveManualLocation}
            onUpdatePrayer={handleUpdatePrayer}
            onChangeTheme={handleChangeTheme}
            onChangePrayerSource={handleChangePrayerSource}
            autostartEnabled={autostartEnabled}
            onToggleAutostart={handleToggleAutostart}
            onResetDefaults={handleResetDefaults}
          />
        )}
      </main>

      {activeLock && (
        <LockScreen
          session={activeLock}
          nowMs={nowMs}
          onEmergencyUnlock={handleEmergencyUnlock}
        />
      )}
    </div>
  );
}
