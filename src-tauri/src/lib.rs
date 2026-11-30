use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, State, WindowEvent,
};

struct LockState {
    is_locked: AtomicBool,
}

#[tauri::command]
fn lock_screen(window: tauri::WebviewWindow, state: State<'_, LockState>) -> Result<(), String> {
    state.is_locked.store(true, Ordering::SeqCst);
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_fullscreen(true);
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();
    Ok(())
}

#[tauri::command]
fn unlock_screen(window: tauri::WebviewWindow, state: State<'_, LockState>) -> Result<(), String> {
    state.is_locked.store(false, Ordering::SeqCst);
    let _ = window.set_always_on_top(false);
    let _ = window.set_fullscreen(false);
    Ok(())
}

#[tauri::command]
fn get_lock_state(state: State<'_, LockState>) -> bool {
    state.is_locked.load(Ordering::SeqCst)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(LockState {
            is_locked: AtomicBool::new(false),
        })
        .setup(|app| {
            let open_item =
                MenuItem::with_id(app, "open", "Buka ShalatGuard", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("ShalatGuard Desktop")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        let state = app.state::<LockState>();
                        if !state.is_locked.load(Ordering::SeqCst) {
                            app.exit(0);
                        } else if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let state = window.state::<LockState>();
                if state.is_locked.load(Ordering::SeqCst) {
                    api.prevent_close();
                } else {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            lock_screen,
            unlock_screen,
            get_lock_state
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
