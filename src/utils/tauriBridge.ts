import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { openUrl } from '@tauri-apps/plugin-opener';

export interface OverlayContext {
  prayerLabel: string;
}

export interface UpdateProgressEvent {
  stage: 'downloading' | 'verifying' | 'installing' | 'error';
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  message: string;
}

export interface InAppUpdatePayload {
  downloadUrl: string;
  assetName: string | null;
  checksumUrl: string | null;
}

export interface ScheduledLockWindowPayload {
  windowId: string;
  prayerKey: string;
  prayerLabel: string;
  lockTriggerMs: number;
  lockEndMs: number;
  enabled: boolean;
}

export interface LockScheduleSyncPayload {
  windows: ScheduledLockWindowPayload[];
  cooldownUntilMs: number | null;
  completedWindowIds: string[];
}

export interface PrayerLockTriggerEvent {
  windowId: string;
  prayerKey: string;
  prayerLabel: string;
  startedAtMs: number;
  endsAtMs: number;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __SHALATGUARD_OVERLAY__?: OverlayContext;
  }
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.__TAURI_INTERNALS__ !== 'undefined'
  );
}

export function getOverlayContext(): OverlayContext | null {
  if (typeof window === 'undefined') return null;
  return window.__SHALATGUARD_OVERLAY__ ?? null;
}

export async function invokeLockScreen(prayerLabel?: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('lock_screen', { prayerLabel: prayerLabel ?? null });
  } catch {
    // Non-fatal fallback if invoked outside a Tauri desktop window
  }
}

export async function invokeUnlockScreen(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('unlock_screen');
  } catch {
    // Non-fatal fallback
  }
}

export async function listenUpdateDownloadProgress(
  onProgress: (payload: UpdateProgressEvent) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<UpdateProgressEvent>('update-download-progress', (event) => {
    if (event.payload) {
      onProgress(event.payload);
    }
  });
}

export async function invokeDownloadAndInstallUpdate(
  payload: InAppUpdatePayload
): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error('Instalasi langsung hanya tersedia pada aplikasi desktop.');
  }
  await invoke('download_and_install_update', { request: payload });
}

export async function invokeSyncLockSchedule(
  schedule: LockScheduleSyncPayload
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('sync_lock_schedule', { schedule });
  } catch {
    // Non-fatal fallback outside Tauri
  }
}

export async function invokeGetAutostartEnabled(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    return await invoke<boolean>('get_autostart_enabled');
  } catch {
    return false;
  }
}

export async function invokeSetAutostartEnabled(
  enabled: boolean
): Promise<boolean> {
  if (!isTauriRuntime()) return enabled;
  return invoke<boolean>('set_autostart_enabled', { enabled });
}

export async function listenPrayerLockTriggered(
  onTrigger: (payload: PrayerLockTriggerEvent) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<PrayerLockTriggerEvent>('prayer-lock-triggered', (event) => {
    if (event.payload) {
      onTrigger(event.payload);
    }
  });
}

export async function openExternalUrl(
  url: string
): Promise<'tauri' | 'browser' | 'failed'> {
  if (!/^https?:\/\//i.test(url)) {
    return 'failed';
  }

  if (isTauriRuntime()) {
    try {
      await openUrl(url);
      return 'tauri';
    } catch {
      // Fallback to browser window.open below
    }
  }

  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
      return 'browser';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}
