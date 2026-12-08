import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import type {
  ProcessGuardReport,
  ProcessGuardSettings,
} from '../types/prayer';

export interface OverlayContext {
  prayerLabel: string;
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

export async function invokeScanProcesses(
  request: ProcessGuardSettings
): Promise<ProcessGuardReport> {
  if (!isTauriRuntime()) {
    return {
      timestampMs: Date.now(),
      dryRun: true,
      scannedCount: 0,
      closed: [],
      protectedSkipped: [],
      failed: [],
    };
  }
  return invoke<ProcessGuardReport>('scan_running_processes', {
    request: { ...request, dryRun: true },
  });
}

export async function invokeEnforceProcessGuard(
  request: ProcessGuardSettings
): Promise<ProcessGuardReport> {
  if (!isTauriRuntime()) {
    return {
      timestampMs: Date.now(),
      dryRun: request.dryRun,
      scannedCount: 0,
      closed: [],
      protectedSkipped: [],
      failed: [],
    };
  }
  return invoke<ProcessGuardReport>('enforce_process_guard', { request });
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
