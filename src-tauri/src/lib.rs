mod process_guard;

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};

struct LockState {
    is_locked: AtomicBool,
    overlay_labels: Mutex<Vec<String>>,
}

fn destroy_overlays(app: &AppHandle, state: &LockState) {
    if let Ok(mut labels) = state.overlay_labels.lock() {
        for label in labels.drain(..) {
            if let Some(overlay) = app.get_webview_window(&label) {
                let _ = overlay.destroy();
            }
        }
    }
}

#[tauri::command]
fn lock_screen(
    window: tauri::WebviewWindow,
    app: AppHandle,
    state: State<'_, LockState>,
    prayer_label: Option<String>,
) -> Result<(), String> {
    state.is_locked.store(true, Ordering::SeqCst);
    destroy_overlays(&app, &state);

    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_always_on_top(true);
    let _ = window.set_fullscreen(true);

    let current_mon = window.current_monitor().ok().flatten();
    let current_bounds = current_mon.as_ref().map(|m| {
        (
            m.position().x,
            m.position().y,
            m.size().width,
            m.size().height,
        )
    });

    let label_text = prayer_label.unwrap_or_else(|| "Shalat".to_string());
    let init_script = format!(
        "window.__SHALATGUARD_OVERLAY__ = {{ prayerLabel: {:?} }};",
        label_text
    );

    if let Ok(monitors) = window.available_monitors() {
        let mut created_labels = Vec::new();

        for (idx, monitor) in monitors.into_iter().enumerate() {
            let pos = monitor.position();
            let size = monitor.size();

            let is_main_monitor = match current_bounds {
                Some((cx, cy, cw, ch)) => {
                    pos.x == cx && pos.y == cy && size.width == cw && size.height == ch
                }
                None => idx == 0,
            };

            if is_main_monitor {
                continue;
            }

            let overlay_label = format!("lock-overlay-{}", idx);
            if let Some(existing) = app.get_webview_window(&overlay_label) {
                let _ = existing.destroy();
            }

            if let Ok(overlay) = WebviewWindowBuilder::new(
                &app,
                &overlay_label,
                WebviewUrl::App("index.html".into()),
            )
            .title("ShalatGuard Lock Screen")
            .visible(false)
            .decorations(false)
            .resizable(false)
            .skip_taskbar(true)
            .always_on_top(true)
            .initialization_script(&init_script)
            .build()
            {
                let _ = overlay.set_position(PhysicalPosition::new(pos.x, pos.y));
                let _ = overlay.set_size(PhysicalSize::new(size.width, size.height));
                let _ = overlay.set_fullscreen(true);
                let _ = overlay.set_always_on_top(true);
                let _ = overlay.show();
                created_labels.push(overlay_label);
            }
        }

        if let Ok(mut labels) = state.overlay_labels.lock() {
            *labels = created_labels;
        }
    }

    let _ = window.set_focus();
    Ok(())
}

#[tauri::command]
fn unlock_screen(
    window: tauri::WebviewWindow,
    app: AppHandle,
    state: State<'_, LockState>,
) -> Result<(), String> {
    state.is_locked.store(false, Ordering::SeqCst);
    destroy_overlays(&app, &state);
    let _ = window.set_always_on_top(false);
    let _ = window.set_fullscreen(false);
    Ok(())
}

#[tauri::command]
fn get_lock_state(state: State<'_, LockState>) -> bool {
    state.is_locked.load(Ordering::SeqCst)
}

#[tauri::command]
fn scan_running_processes(
    mut request: process_guard::ProcessGuardRequest,
) -> Result<process_guard::ProcessGuardReport, String> {
    request.dry_run = true;
    Ok(process_guard::evaluate_and_enforce(request))
}

#[tauri::command]
fn enforce_process_guard(
    request: process_guard::ProcessGuardRequest,
) -> Result<process_guard::ProcessGuardReport, String> {
    Ok(process_guard::evaluate_and_enforce(request))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(LockState {
            is_locked: AtomicBool::new(false),
            overlay_labels: Mutex::new(Vec::new()),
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
                } else if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            lock_screen,
            unlock_screen,
            get_lock_state,
            scan_running_processes,
            enforce_process_guard
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
