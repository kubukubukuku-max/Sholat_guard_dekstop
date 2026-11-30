import { invoke } from '@tauri-apps/api/core';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.__TAURI_INTERNALS__ !== 'undefined'
  );
}

export async function invokeLockScreen(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('lock_screen');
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
