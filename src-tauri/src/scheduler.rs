#![forbid(unsafe_code)]

use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

pub const PRAYER_LOCK_TRIGGERED_EVENT: &str = "prayer-lock-triggered";
const MAX_LOG_BYTES: u64 = 256 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledLockWindow {
    pub window_id: String,
    pub prayer_key: String,
    pub prayer_label: String,
    pub lock_trigger_ms: i64,
    pub lock_end_ms: i64,
    pub enabled: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockScheduleSync {
    pub windows: Vec<ScheduledLockWindow>,
    pub cooldown_until_ms: Option<i64>,
    pub completed_window_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrayerLockTriggerEvent {
    pub window_id: String,
    pub prayer_key: String,
    pub prayer_label: String,
    pub started_at_ms: i64,
    pub ends_at_ms: i64,
}

pub fn now_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn find_due_lock_window(
    now_ms: i64,
    schedule: &LockScheduleSync,
) -> Option<ScheduledLockWindow> {
    if let Some(cooldown_until) = schedule.cooldown_until_ms {
        if now_ms < cooldown_until {
            return None;
        }
    }

    for window in &schedule.windows {
        if !window.enabled {
            continue;
        }
        if schedule
            .completed_window_ids
            .iter()
            .any(|id| id == &window.window_id)
        {
            continue;
        }
        if now_ms >= window.lock_trigger_ms && now_ms < window.lock_end_ms {
            return Some(window.clone());
        }
    }

    None
}

pub fn save_schedule_cache(path: &Path, schedule: &LockScheduleSync) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Gagal membuat direktori cache jadwal: {e}"))?;
    }
    let json = serde_json::to_string(schedule)
        .map_err(|e| format!("Gagal serialisasi cache jadwal: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Gagal menyimpan cache jadwal: {e}"))
}

pub fn load_schedule_cache(path: &Path) -> Option<LockScheduleSync> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str::<LockScheduleSync>(&raw).ok()
}

pub fn append_scheduler_log(path: &Path, message: &str) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }

    if let Ok(meta) = fs::metadata(path) {
        if meta.len() > MAX_LOG_BYTES {
            let _ = fs::write(path, "");
        }
    }

    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "[{}] {}", now_epoch_ms(), message);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_window(id: &str, trigger: i64, end: i64, enabled: bool) -> ScheduledLockWindow {
        ScheduledLockWindow {
            window_id: id.to_string(),
            prayer_key: "isha".to_string(),
            prayer_label: "Isya".to_string(),
            lock_trigger_ms: trigger,
            lock_end_ms: end,
            enabled,
        }
    }

    #[test]
    fn find_due_lock_window_triggers_inside_active_window() {
        let sched = LockScheduleSync {
            windows: vec![sample_window("2026-12-08:isha", 1_000, 10_000, true)],
            cooldown_until_ms: None,
            completed_window_ids: vec![],
        };

        assert!(find_due_lock_window(999, &sched).is_none());
        let active = find_due_lock_window(1_000, &sched).expect("should trigger at boundary");
        assert_eq!(active.window_id, "2026-12-08:isha");
        assert!(find_due_lock_window(5_000, &sched).is_some());
        assert!(find_due_lock_window(10_000, &sched).is_none());
    }

    #[test]
    fn find_due_lock_window_respects_disabled_completed_and_cooldown() {
        let mut sched = LockScheduleSync {
            windows: vec![
                sample_window("2026-12-08:maghrib", 1_000, 10_000, false),
                sample_window("2026-12-08:isha", 2_000, 12_000, true),
            ],
            cooldown_until_ms: Some(5_000),
            completed_window_ids: vec![],
        };

        assert!(find_due_lock_window(3_000, &sched).is_none());

        sched.cooldown_until_ms = None;
        let hit = find_due_lock_window(3_000, &sched).expect("should match enabled isha");
        assert_eq!(hit.window_id, "2026-12-08:isha");

        sched
            .completed_window_ids
            .push("2026-12-08:isha".to_string());
        assert!(find_due_lock_window(3_000, &sched).is_none());
    }

    #[test]
    fn schedule_cache_round_trip_and_30_day_window_lookup() {
        let unique = format!("sg_sched_test_{}_{}", std::process::id(), now_epoch_ms());
        let base_dir = std::env::temp_dir().join(unique);
        let cache_path = base_dir.join("schedule_cache.json");

        let windows: Vec<ScheduledLockWindow> = (0..160)
            .map(|i| {
                let start = 1_000_000 + (i as i64) * 100_000;
                sample_window(&format!("day-{i}:dhuhr"), start, start + 50_000, true)
            })
            .collect();

        let sched = LockScheduleSync {
            windows,
            cooldown_until_ms: None,
            completed_window_ids: vec!["day-0:dhuhr".to_string()],
        };

        save_schedule_cache(&cache_path, &sched).expect("save cache");
        let loaded = load_schedule_cache(&cache_path).expect("load cache");
        assert_eq!(loaded.windows.len(), 160);

        // Day 29 window (index 145) is found immediately from loaded cache
        let target_start = 1_000_000 + 145 * 100_000;
        let hit = find_due_lock_window(target_start + 5_000, &loaded)
            .expect("should find 30-day cached window");
        assert_eq!(hit.window_id, "day-145:dhuhr");

        let _ = fs::remove_dir_all(&base_dir);
    }
}
