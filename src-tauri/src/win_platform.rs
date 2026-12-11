use std::fs;
use std::path::Path;
use tauri::WebviewWindow;

pub const AUTOSTART_VALUE_NAME: &str = "ShalatGuard Desktop";

pub fn build_autostart_command(exe_path: &str) -> String {
    format!("\"{}\" --background", exe_path.trim())
}

#[cfg(windows)]
mod imp {
    use super::*;
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, SetForegroundWindow,
        SetWindowPos, ShowWindow, HWND_TOPMOST, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_SHOW,
    };
    use winreg::enums::*;
    use winreg::RegKey;

    const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";

    pub fn is_autostart_enabled() -> bool {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let Ok(key) = hkcu.open_subkey(RUN_SUBKEY) else {
            return false;
        };
        let val: Result<String, _> = key.get_value(AUTOSTART_VALUE_NAME);
        matches!(val, Ok(s) if !s.trim().is_empty())
    }

    pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if enabled {
            let exe_path = std::env::current_exe()
                .map_err(|e| format!("Gagal menemukan lokasi executable aplikasi: {e}"))?;
            let exe_str = exe_path.to_string_lossy().to_string();
            let cmd = build_autostart_command(&exe_str);
            let (key, _) = hkcu
                .create_subkey(RUN_SUBKEY)
                .map_err(|e| format!("Gagal membuka registry startup Windows: {e}"))?;
            key.set_value(AUTOSTART_VALUE_NAME, &cmd)
                .map_err(|e| format!("Gagal menyimpan pengaturan auto-start: {e}"))?;
            Ok(true)
        } else {
            if let Ok(key) = hkcu.open_subkey_with_flags(RUN_SUBKEY, KEY_SET_VALUE) {
                match key.delete_value(AUTOSTART_VALUE_NAME) {
                    Ok(()) => {}
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                    Err(e) => {
                        return Err(format!("Gagal menghapus pengaturan auto-start: {e}"));
                    }
                }
            }
            Ok(false)
        }
    }

    pub fn ensure_default_autostart_once(data_dir: &Path) -> bool {
        let flag_path = data_dir.join("autostart_initialized.flag");
        if !flag_path.exists() {
            let enabled = set_autostart_enabled(true).unwrap_or(false);
            let _ = fs::create_dir_all(data_dir);
            let _ = fs::write(&flag_path, b"1");
            return enabled;
        }
        if is_autostart_enabled() {
            let _ = set_autostart_enabled(true);
            return true;
        }
        false
    }

    pub fn force_window_topmost_and_foreground(window: &WebviewWindow) {
        let Ok(raw_hwnd) = window.hwnd() else {
            return;
        };
        let hwnd = raw_hwnd.0 as HWND;
        if hwnd.is_null() {
            return;
        }

        // SAFETY: Win32 window Z-order and thread input queue attachment for our own HWND.
        unsafe {
            ShowWindow(hwnd, SW_SHOW);

            let fg_hwnd = GetForegroundWindow();
            let fg_thread = if !fg_hwnd.is_null() {
                GetWindowThreadProcessId(fg_hwnd, std::ptr::null_mut())
            } else {
                0
            };
            let cur_thread = GetCurrentThreadId();
            let attached = fg_thread != 0 && fg_thread != cur_thread;

            if attached {
                AttachThreadInput(fg_thread, cur_thread, 1);
            }

            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
            BringWindowToTop(hwnd);
            SetForegroundWindow(hwnd);

            if attached {
                AttachThreadInput(fg_thread, cur_thread, 0);
            }
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;

    pub fn is_autostart_enabled() -> bool {
        false
    }

    pub fn set_autostart_enabled(_enabled: bool) -> Result<bool, String> {
        Ok(false)
    }

    pub fn ensure_default_autostart_once(_data_dir: &Path) -> bool {
        false
    }

    pub fn force_window_topmost_and_foreground(window: &WebviewWindow) {
        let _ = window.set_always_on_top(true);
        let _ = window.set_focus();
    }
}

pub use imp::{
    ensure_default_autostart_once, force_window_topmost_and_foreground, is_autostart_enabled,
    set_autostart_enabled,
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_autostart_command_quotes_path_and_adds_background_flag() {
        assert_eq!(
            build_autostart_command(
                "C:\\Users\\user\\AppData\\Local\\ShalatGuard Desktop\\shalatguard-desktop.exe"
            ),
            "\"C:\\Users\\user\\AppData\\Local\\ShalatGuard Desktop\\shalatguard-desktop.exe\" --background"
        );
    }
}
