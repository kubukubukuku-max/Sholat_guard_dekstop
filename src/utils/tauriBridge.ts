import { invoke } from '@tauri-apps/api/core';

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
