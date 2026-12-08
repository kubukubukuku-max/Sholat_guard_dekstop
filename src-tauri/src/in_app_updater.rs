#![forbid(unsafe_code)]

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

pub const ALLOWED_DOWNLOAD_PREFIX: &str =
    "https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/download/";
pub const UPDATE_PROGRESS_EVENT: &str = "update-download-progress";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InAppUpdateRequest {
    pub download_url: String,
    pub asset_name: Option<String>,
    pub checksum_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressPayload {
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: Option<u8>,
    pub message: String,
}

pub fn validate_release_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with(ALLOWED_DOWNLOAD_PREFIX) {
        return Err(
            "URL pembaruan ditolak karena tidak berasal dari rilis resmi GitHub ShalatGuard."
                .to_string(),
        );
    }
    if trimmed.contains("..")
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err("URL pembaruan mengandung karakter tidak valid.".to_string());
    }
    Ok(())
}

pub fn sanitize_installer_filename(
    url: &str,
    asset_name: Option<&str>,
) -> Result<String, String> {
    let raw_candidate = asset_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| url.trim().split('/').next_back().map(|s| s.split('?').next().unwrap_or(s)))
        .unwrap_or("");

    if raw_candidate.is_empty()
        || raw_candidate.contains('/')
        || raw_candidate.contains('\\')
        || raw_candidate.contains("..")
    {
        return Err("Nama file installer pembaruan tidak valid.".to_string());
    }

    if !raw_candidate.to_ascii_lowercase().ends_with(".exe") {
        return Err(
            "Pembaruan otomatis di dalam aplikasi hanya mendukung installer Windows (.exe)."
                .to_string(),
        );
    }

    Ok(raw_candidate.to_string())
}

pub fn format_sha256_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(&mut out, "{b:02x}");
    }
    out
}

pub fn parse_sha256sums_entry(contents: &str, filename: &str) -> Option<String> {
    let target = filename.trim().to_ascii_lowercase();
    for line in contents.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut parts = trimmed.splitn(2, char::is_whitespace);
        let hash_raw = parts.next()?.trim();
        let file_raw = parts.next()?.trim().trim_start_matches('*').trim();

        let file_base = file_raw
            .rsplit(['/', '\\'])
            .next()
            .unwrap_or(file_raw)
            .to_ascii_lowercase()
            .replace(' ', ".");
        let target_norm = target.replace(' ', ".");

        if file_base == target_norm
            && hash_raw.len() == 64
            && hash_raw.chars().all(|c| c.is_ascii_hexdigit())
        {
            return Some(hash_raw.to_ascii_lowercase());
        }
    }
    None
}

fn emit_progress(
    app: &AppHandle,
    stage: &str,
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
    percent: Option<u8>,
    message: impl Into<String>,
) {
    let _ = app.emit(
        UPDATE_PROGRESS_EVENT,
        UpdateProgressPayload {
            stage: stage.to_string(),
            downloaded_bytes,
            total_bytes,
            percent,
            message: message.into(),
        },
    );
}

pub fn run_in_app_update(app: AppHandle, req: InAppUpdateRequest) -> Result<(), String> {
    validate_release_url(&req.download_url)?;
    let safe_filename =
        sanitize_installer_filename(&req.download_url, req.asset_name.as_deref())?;

    if let Some(ref c_url) = req.checksum_url {
        if !c_url.trim().is_empty() {
            validate_release_url(c_url)?;
        }
    }

    let client = reqwest::blocking::Client::builder()
        .user_agent("ShalatGuard-Desktop-Updater/1.4")
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| format!("Gagal menginisialisasi klien unduhan: {e}"))?;

    emit_progress(
        &app,
        "downloading",
        0,
        None,
        Some(0),
        "Menghubungi GitHub Releases...",
    );

    let mut response = client
        .get(req.download_url.trim())
        .send()
        .map_err(|e| format!("Gagal mengunduh pembaruan: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Server pembaruan mengembalikan status HTTP {}.",
            response.status().as_u16()
        ));
    }
    if response.url().scheme() != "https" {
        return Err("Unduhan pembaruan dibatalkan karena tidak menggunakan HTTPS.".to_string());
    }

    let total_bytes = response.content_length();
    let update_dir = std::env::temp_dir().join("shalatguard-updates");
    fs::create_dir_all(&update_dir)
        .map_err(|e| format!("Gagal membuat folder sementara pembaruan: {e}"))?;

    let installer_path = update_dir.join(&safe_filename);
    let mut hasher = Sha256::new();
    let mut downloaded_bytes: u64 = 0;

    {
        let mut file = File::create(&installer_path)
            .map_err(|e| format!("Gagal menyiapkan file installer: {e}"))?;

        let mut buf = [0u8; 64 * 1024];
        let mut last_percent: Option<u8> = Some(0);
        let mut last_emit = Instant::now();

        loop {
            let n = response
                .read(&mut buf)
                .map_err(|e| format!("Koneksi terputus saat mengunduh pembaruan: {e}"))?;
            if n == 0 {
                break;
            }

            if let Err(e) = file.write_all(&buf[..n]) {
                let _ = fs::remove_file(&installer_path);
                return Err(format!("Gagal menulis file installer: {e}"));
            }

            hasher.update(&buf[..n]);
            downloaded_bytes += n as u64;

            let pct = total_bytes.map(|total| {
                if total == 0 {
                    100
                } else {
                    ((downloaded_bytes.saturating_mul(100)) / total).min(100) as u8
                }
            });

            let percent_changed = pct != last_percent;
            if percent_changed || last_emit.elapsed() >= Duration::from_millis(120) {
                last_percent = pct;
                last_emit = Instant::now();
                let msg = match pct {
                    Some(p) => format!("Mengunduh pembaruan ({p}%)..."),
                    None => "Mengunduh pembaruan...".to_string(),
                };
                emit_progress(
                    &app,
                    "downloading",
                    downloaded_bytes,
                    total_bytes,
                    pct,
                    msg,
                );
            }
        }

        file.flush()
            .map_err(|e| format!("Gagal menyelesaikan penulisan file installer: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("Gagal menyinkronkan file installer: {e}"))?;
    }

    emit_progress(
        &app,
        "verifying",
        downloaded_bytes,
        total_bytes,
        Some(100),
        "Memverifikasi integritas SHA-256...",
    );

    let actual_sha256 = format_sha256_hex(&hasher.finalize());

    if let Some(ref c_url) = req.checksum_url {
        let trimmed_c_url = c_url.trim();
        if !trimmed_c_url.is_empty() {
            if let Ok(checksum_resp) = client.get(trimmed_c_url).send() {
                if checksum_resp.status().is_success() {
                    if let Ok(checksum_text) = checksum_resp.text() {
                        if let Some(expected_sha256) =
                            parse_sha256sums_entry(&checksum_text, &safe_filename)
                        {
                            if actual_sha256 != expected_sha256 {
                                let _ = fs::remove_file(&installer_path);
                                return Err(
                                    "Verifikasi integritas SHA-256 gagal. File unduhan dibatalkan demi keamanan."
                                        .to_string(),
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    emit_progress(
        &app,
        "installing",
        downloaded_bytes,
        total_bytes,
        Some(100),
        "Memasang pembaruan dan memulai ulang ShalatGuard...",
    );

    #[cfg(windows)]
    {
        std::process::Command::new(&installer_path)
            .args(["/P", "/UPDATE", "/R"])
            .spawn()
            .map_err(|e| format!("Gagal menjalankan installer pembaruan: {e}"))?;

        std::thread::sleep(Duration::from_millis(250));
        app.exit(0);
        Ok(())
    }

    #[cfg(not(windows))]
    {
        let _ = fs::remove_file(&installer_path);
        Err("Instalasi otomatis di dalam aplikasi saat ini hanya didukung pada Windows.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_release_url_accepts_only_official_github_releases() {
        assert!(validate_release_url(
            "https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/download/v1.4.0/ShalatGuard.Desktop_1.4.0_x64-setup.exe"
        )
        .is_ok());

        assert!(validate_release_url(
            "https://evil.example.com/ShalatGuard.Desktop_1.4.0_x64-setup.exe"
        )
        .is_err());

        assert!(validate_release_url(
            "http://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/download/v1.4.0/setup.exe"
        )
        .is_err());

        assert!(validate_release_url(
            "https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/download/../setup.exe"
        )
        .is_err());
    }

    #[test]
    fn sanitize_installer_filename_rejects_traversal_and_non_exe() {
        assert_eq!(
            sanitize_installer_filename(
                "https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/download/v1.4.0/ShalatGuard.Desktop_1.4.0_x64-setup.exe",
                None
            )
            .unwrap(),
            "ShalatGuard.Desktop_1.4.0_x64-setup.exe"
        );

        assert!(sanitize_installer_filename("https://example.com/a.exe", Some("../evil.exe")).is_err());
        assert!(sanitize_installer_filename("https://example.com/a.msi", None).is_err());
    }

    #[test]
    fn parse_sha256sums_entry_extracts_matching_digest() {
        let sums = "\
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  ShalatGuard.Desktop_1.4.0_x64-setup.exe
aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa *ShalatGuard.Desktop_1.4.0_x64_en-US.msi
";
        assert_eq!(
            parse_sha256sums_entry(sums, "ShalatGuard.Desktop_1.4.0_x64-setup.exe").as_deref(),
            Some("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
        );
        assert_eq!(
            parse_sha256sums_entry(sums, "ShalatGuard Desktop_1.4.0_x64-setup.exe").as_deref(),
            Some("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
        );
        assert_eq!(
            parse_sha256sums_entry(sums, "ShalatGuard.Desktop_1.4.0_x64_en-US.msi").as_deref(),
            Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        );
        assert!(parse_sha256sums_entry(sums, "missing.exe").is_none());
    }

    #[test]
    fn format_sha256_hex_formats_lowercase_digest() {
        let empty_digest = Sha256::digest(b"");
        assert_eq!(
            format_sha256_hex(&empty_digest),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
    }
}
