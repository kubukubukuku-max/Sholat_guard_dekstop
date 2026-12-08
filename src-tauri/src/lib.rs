mod in_app_updater;
mod scheduler;

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

struct LockState {
    is_locked: AtomicBool,
    is_updating: AtomicBool,
    overlay_labels: Mutex<Vec<String>>,
    schedule: Mutex<scheduler::LockScheduleSync>,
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

fn apply_lock_screen(
    window: &tauri::WebviewWindow,
    app: &AppHandle,
    state: &LockState,
    prayer_label: Option<String>,
) {
    state.is_locked.store(true, Ordering::SeqCst);
    destroy_overlays(app, state);

    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_skip_taskbar(true);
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
                app,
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

    let app_for_focus = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(150));
        let app_inner = app_for_focus.clone();
        let _ = app_for_focus.run_on_main_thread(move || {
            let state = app_inner.state::<LockState>();
            if state.is_locked.load(Ordering::SeqCst) {
                if let Some(win) = app_inner.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_always_on_top(true);
                    let _ = win.set_fullscreen(true);
                    let _ = win.set_focus();
                }
            }
        });
    });
}

#[tauri::command]
fn lock_screen(
    window: tauri::WebviewWindow,
    app: AppHandle,
    state: State<'_, LockState>,
    prayer_label: Option<String>,
) -> Result<(), String> {
    apply_lock_screen(&window, &app, &state, prayer_label);
    Ok(())
}

#[tauri::command]
fn sync_lock_schedule(
    state: State<'_, LockState>,
    schedule: scheduler::LockScheduleSync,
) -> Result<(), String> {
    if let Ok(mut guard) = state.schedule.lock() {
        *guard = schedule;
        Ok(())
    } else {
        Err("Gagal memperbarui jadwal latar belakang.".to_string())
    }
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
    let _ = window.set_skip_taskbar(false);
    Ok(())
}

#[tauri::command]
fn get_lock_state(state: State<'_, LockState>) -> bool {
    state.is_locked.load(Ordering::SeqCst)
}

#[tauri::command]
async fn download_and_install_update(
    app: AppHandle,
    state: State<'_, LockState>,
    request: in_app_updater::InAppUpdateRequest,
) -> Result<(), String> {
    if state.is_locked.load(Ordering::SeqCst) {
        return Err("Tidak dapat memasang pembaruan saat layar blokir shalat sedang aktif.".to_string());
    }

    if state
        .is_updating
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("Proses pengunduhan pembaruan sedang berjalan.".to_string());
    }

    let app_clone = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        in_app_updater::run_in_app_update(app_clone, request)
    })
    .await;

    state.is_updating.store(false, Ordering::SeqCst);

    match result {
        Ok(inner) => inner,
        Err(e) => Err(format!("Gagal menjalankan proses pembaruan: {e}")),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(LockState {
            is_locked: AtomicBool::new(false),
            is_updating: AtomicBool::new(false),
            overlay_labels: Mutex::new(Vec::new()),
            schedule: Mutex::new(scheduler::LockScheduleSync::default()),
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

            let bg_app = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(1));
                let state = bg_app.state::<LockState>();
                if state.is_locked.load(Ordering::SeqCst) {
                    continue;
                }

                let due = state.schedule.lock().ok().and_then(|sched| {
                    scheduler::find_due_lock_window(scheduler::now_epoch_ms(), &sched)
                });

                if let Some(win_entry) = due {
                    let app_main = bg_app.clone();
                    let _ = bg_app.run_on_main_thread(move || {
                        let state = app_main.state::<LockState>();
                        if state.is_locked.load(Ordering::SeqCst) {
                            return;
                        }
                        if let Some(main_win) = app_main.get_webview_window("main") {
                            apply_lock_screen(
                                &main_win,
                                &app_main,
                                &state,
                                Some(win_entry.prayer_label.clone()),
                            );
                            let _ = app_main.emit(
                                scheduler::PRAYER_LOCK_TRIGGERED_EVENT,
                                scheduler::PrayerLockTriggerEvent {
                                    window_id: win_entry.window_id,
                                    prayer_key: win_entry.prayer_key,
                                    prayer_label: win_entry.prayer_label,
                                    started_at_ms: win_entry.lock_trigger_ms,
                                    ends_at_ms: win_entry.lock_end_ms,
                                },
                            );
                        }
                    });
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                let state = window.state::<LockState>();
                if state.is_locked.load(Ordering::SeqCst) {
                    api.prevent_close();
                } else if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            WindowEvent::Focused(false) => {
                let state = window.state::<LockState>();
                if state.is_locked.load(Ordering::SeqCst) && window.label() == "main" {
                    let _ = window.set_always_on_top(true);
                    let _ = window.set_fullscreen(true);
                    let _ = window.set_focus();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            lock_screen,
            unlock_screen,
            get_lock_state,
            sync_lock_schedule,
            download_and_install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
