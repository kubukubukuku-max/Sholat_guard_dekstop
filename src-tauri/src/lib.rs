mod in_app_updater;
mod scheduler;
mod win_platform;

use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, AtomicI64, Ordering},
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
    active_lock_end_ms: AtomicI64,
    overlay_labels: Mutex<Vec<String>>,
    schedule: Mutex<scheduler::LockScheduleSync>,
    data_dir: Mutex<Option<PathBuf>>,
}

fn log_event(state: &LockState, message: &str) {
    if let Ok(guard) = state.data_dir.lock() {
        if let Some(ref dir) = *guard {
            scheduler::append_scheduler_log(&dir.join("scheduler.log"), message);
        }
    }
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
    lock_end_ms: Option<i64>,
) {
    state.is_locked.store(true, Ordering::SeqCst);
    if let Some(end_ms) = lock_end_ms {
        state.active_lock_end_ms.store(end_ms, Ordering::SeqCst);
    }
    destroy_overlays(app, state);

    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_fullscreen(true);
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_always_on_top(true);
    win_platform::force_window_topmost_and_foreground(window);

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
                win_platform::force_window_topmost_and_foreground(&overlay);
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
        for delay_ms in [150u64, 350u64] {
            std::thread::sleep(std::time::Duration::from_millis(delay_ms));
            let app_inner = app_for_focus.clone();
            let _ = app_for_focus.run_on_main_thread(move || {
                let state = app_inner.state::<LockState>();
                if state.is_locked.load(Ordering::SeqCst) {
                    if let Some(win) = app_inner.get_webview_window("main") {
                        let _ = win.show();
                        let _ = win.set_fullscreen(true);
                        let _ = win.set_always_on_top(true);
                        win_platform::force_window_topmost_and_foreground(&win);
                        let _ = win.set_focus();
                    }
                }
            });
        }
    });
}

fn apply_unlock_screen(
    window: &tauri::WebviewWindow,
    app: &AppHandle,
    state: &LockState,
    reason: &str,
) {
    state.is_locked.store(false, Ordering::SeqCst);
    state.active_lock_end_ms.store(0, Ordering::SeqCst);
    destroy_overlays(app, state);
    let _ = window.set_always_on_top(false);
    let _ = window.set_fullscreen(false);
    let _ = window.set_skip_taskbar(false);
    log_event(state, reason);
}

#[tauri::command]
fn lock_screen(
    window: tauri::WebviewWindow,
    app: AppHandle,
    state: State<'_, LockState>,
    prayer_label: Option<String>,
) -> Result<(), String> {
    log_event(
        &state,
        &format!("lock_screen_invoked label={}", prayer_label.as_deref().unwrap_or("Shalat")),
    );
    apply_lock_screen(&window, &app, &state, prayer_label, None);
    Ok(())
}

#[tauri::command]
fn sync_lock_schedule(
    state: State<'_, LockState>,
    schedule: scheduler::LockScheduleSync,
) -> Result<(), String> {
    let window_count = schedule.windows.len();
    let completed_count = schedule.completed_window_ids.len();
    let has_cooldown = schedule.cooldown_until_ms.is_some();

    if let Ok(guard_dir) = state.data_dir.lock() {
        if let Some(ref dir) = *guard_dir {
            let _ = scheduler::save_schedule_cache(&dir.join("schedule_cache.json"), &schedule);
        }
    }

    if let Ok(mut guard) = state.schedule.lock() {
        *guard = schedule;
        log_event(
            &state,
            &format!(
                "sync_lock_schedule windows={} completed={} cooldown={}",
                window_count, completed_count, has_cooldown
            ),
        );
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
    apply_unlock_screen(&window, &app, &state, "unlock_screen_invoked");
    Ok(())
}

#[tauri::command]
fn get_autostart_enabled() -> bool {
    win_platform::is_autostart_enabled()
}

#[tauri::command]
fn set_autostart_enabled(state: State<'_, LockState>, enabled: bool) -> Result<bool, String> {
    let result = win_platform::set_autostart_enabled(enabled)?;
    log_event(&state, &format!("set_autostart_enabled={result}"));
    Ok(result)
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
            active_lock_end_ms: AtomicI64::new(0),
            overlay_labels: Mutex::new(Vec::new()),
            schedule: Mutex::new(scheduler::LockScheduleSync::default()),
            data_dir: Mutex::new(None),
        })
        .setup(|app| {
            let is_background_launch = std::env::args().any(|arg| arg == "--background");
            if let Ok(app_dir) = app.path().app_local_data_dir() {
                let _ = std::fs::create_dir_all(&app_dir);
                let state = app.state::<LockState>();
                if let Ok(mut guard) = state.data_dir.lock() {
                    *guard = Some(app_dir.clone());
                }

                let autostart_active = win_platform::ensure_default_autostart_once(&app_dir);
                let cached_windows =
                    if let Some(cached) = scheduler::load_schedule_cache(&app_dir.join("schedule_cache.json")) {
                        let count = cached.windows.len();
                        if let Ok(mut sched_guard) = state.schedule.lock() {
                            *sched_guard = cached;
                        }
                        count
                    } else {
                        0
                    };

                log_event(
                    &state,
                    &format!(
                        "app_started background={} autostart={} cached_windows={}",
                        is_background_launch, autostart_active, cached_windows
                    ),
                );
            }

            if is_background_launch {
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.hide();
                }
            }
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
            std::thread::spawn(move || {
                let mut tick_count: u64 = 0;
                loop {
                    std::thread::sleep(std::time::Duration::from_secs(1));
                    tick_count = tick_count.wrapping_add(1);

                    let state = bg_app.state::<LockState>();
                    let now_ms = scheduler::now_epoch_ms();

                    if state.is_locked.load(Ordering::SeqCst) {
                        let end_ms = state.active_lock_end_ms.load(Ordering::SeqCst);
                        if end_ms > 0 && now_ms >= end_ms {
                            let app_main = bg_app.clone();
                            let _ = bg_app.run_on_main_thread(move || {
                                let state = app_main.state::<LockState>();
                                if let Some(main_win) = app_main.get_webview_window("main") {
                                    apply_unlock_screen(
                                        &main_win,
                                        &app_main,
                                        &state,
                                        "auto_unlock_elapsed",
                                    );
                                }
                            });
                        } else if tick_count % 2 == 0 {
                            let app_main = bg_app.clone();
                            let _ = bg_app.run_on_main_thread(move || {
                                let state = app_main.state::<LockState>();
                                if state.is_locked.load(Ordering::SeqCst) {
                                    if let Some(main_win) = app_main.get_webview_window("main") {
                                        win_platform::force_window_topmost_and_foreground(&main_win);
                                    }
                                }
                            });
                        }
                        continue;
                    }

                    let due = state
                        .schedule
                        .lock()
                        .ok()
                        .and_then(|sched| scheduler::find_due_lock_window(now_ms, &sched));

                    if let Some(win_entry) = due {
                        let app_main = bg_app.clone();
                        let _ = bg_app.run_on_main_thread(move || {
                            let state = app_main.state::<LockState>();
                            if state.is_locked.load(Ordering::SeqCst) {
                                return;
                            }
                            if let Some(main_win) = app_main.get_webview_window("main") {
                                log_event(
                                    &state,
                                    &format!("bg_lock_triggered window_id={}", win_entry.window_id),
                                );
                                apply_lock_screen(
                                    &main_win,
                                    &app_main,
                                    &state,
                                    Some(win_entry.prayer_label.clone()),
                                    Some(win_entry.lock_end_ms),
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
                    let _ = window.set_fullscreen(true);
                    let _ = window.set_always_on_top(true);
                    if let Some(webview_win) = window.app_handle().get_webview_window("main") {
                        win_platform::force_window_topmost_and_foreground(&webview_win);
                    }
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
            get_autostart_enabled,
            set_autostart_enabled,
            download_and_install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
