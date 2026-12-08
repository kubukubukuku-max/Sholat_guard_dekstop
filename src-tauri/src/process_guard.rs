#![forbid(unsafe_code)]

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};
#[cfg(unix)]
use sysinfo::Signal;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

/// Immutable OS & desktop-shell critical executables (never touched under any circumstance).
const PROTECTED_OS_EXES: &[&str] = &[
    "system",
    "registry",
    "smss",
    "csrss",
    "wininit",
    "winlogon",
    "services",
    "lsass",
    "svchost",
    "dwm",
    "explorer",
    "sihost",
    "taskhostw",
    "runtimebroker",
    "ctfmon",
    "conhost",
    "dllhost",
    "audiodg",
    "spoolsv",
    "msiexec",
    "trustedinstaller",
    "tiworker",
    "fontdrvhost",
    "searchhost",
    "startmenuexperiencehost",
    "shellexperiencehost",
    "securityhealthsystray",
    "securityhealthservice",
    "smartscreen",
    "systemd",
    "init",
    "launchd",
    "windowserver",
    "loginwindow",
    "finder",
    "dock",
    "systemuiserver",
    "dbus-daemon",
    "xorg",
    "xwayland",
    "kwin",
    "gnome-shell",
    "pulseaudio",
    "pipewire",
    "shalatguard-desktop",
    "shalatguard",
];

/// Immutable banking, fintech, hardware-token, accounting, and password-manager executables.
const PROTECTED_BANKING_EXES: &[&str] = &[
    "brimo",
    "livin",
    "mybca",
    "klikbca",
    "bni",
    "bsi",
    "mandiri",
    "octoclicks",
    "digibank",
    "jenius",
    "seabank",
    "jago",
    "bibit",
    "stockbit",
    "ipot",
    "ajaib",
    "pluang",
    "bareksa",
    "ledger-live",
    "ledger live",
    "trezor-suite",
    "exodus",
    "electrum",
    "gnucash",
    "quicken",
    "quickbooks",
    "accurate",
    "jurnal",
    "safenet",
    "etoken",
    "yubico",
    "yubikey-manager",
    "ykman",
    "keepass",
    "keepassxc",
    "1password",
    "bitwarden",
    "dashlane",
    "lastpass",
    "enpass",
    "roboform",
    "protonpass",
];

/// Substring keywords indicating financial, banking, token, or vault processes.
const PROTECTED_BANKING_KEYWORDS: &[&str] = &[
    "bank",
    "banking",
    "klikbca",
    "mandiri",
    "brimo",
    "livin",
    "fintech",
    "token",
    "etoken",
    "yubikey",
    "smartcard",
    "wallet",
    "ledger",
    "trezor",
    "keepass",
    "1password",
    "bitwarden",
];

/// Immutable enterprise VPN, zero-trust tunnel, remote desktop, and endpoint security/AV processes.
const PROTECTED_VPN_SECURITY_EXES: &[&str] = &[
    "openvpn",
    "openvpn-gui",
    "wireguard",
    "tailscale",
    "tailscaled",
    "zerotier-one",
    "nordvpn",
    "expressvpn",
    "protonvpn",
    "mullvad-vpn",
    "mullvad-daemon",
    "cloudflare-warp",
    "warp-svc",
    "vpnagent",
    "vpnui",
    "anyconnect",
    "forticlient",
    "fortitray",
    "globalprotect",
    "pangpa",
    "pangps",
    "pulsesecure",
    "ivanti",
    "zscaler",
    "zsatunnel",
    "zsatray",
    "netskope",
    "stagent",
    "twingate",
    "pritunl",
    "citrix",
    "wfica32",
    "vmware-view",
    "mstsc",
    "msmpeng",
    "nissrv",
    "csfalconservice",
    "crowdstrike",
    "sentinelagent",
    "cbdefense",
    "avp",
    "kaspersky",
    "egui",
    "ekrn",
    "eset",
    "bdagent",
    "bitdefender",
    "mbam",
    "malwarebytes",
    "sophos",
    "norton",
    "symantec",
    "littlesnitch",
    "lulu",
    "ssh",
    "ssh-agent",
    "pageant",
];

/// Web browsers are strictly protected so active Internet Banking TLS/mTLS sessions are never disrupted.
const PROTECTED_BROWSER_EXES: &[&str] = &[
    "chrome",
    "msedge",
    "firefox",
    "brave",
    "safari",
    "opera",
    "arc",
    "vivaldi",
    "chromium",
    "waterfox",
    "librewolf",
];

const PROTECTED_BROWSER_BUNDLE_IDS: &[&str] = &[
    "com.google.chrome",
    "com.microsoft.edgemac",
    "org.mozilla.firefox",
    "com.brave.browser",
    "com.apple.safari",
    "com.operasoftware.opera",
    "company.thebrowser.browser",
    "com.vivaldi.vivaldi",
];

const PROTECTED_PATH_SEGMENTS: &[&str] = &[
    "c:\\windows\\",
    "\\windows\\system32\\",
    "\\windows\\syswow64\\",
    "\\windows defender\\",
    "/system/",
    "/usr/libexec/",
    "/sbin/",
    "/usr/sbin/",
];

const MAX_PROTECTED_LOG_ENTRIES: usize = 50;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlacklistRule {
    pub id: String,
    pub name: String,
    pub category: String,
    pub executables: Vec<String>,
    pub bundle_ids: Vec<String>,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessGuardRequest {
    pub enabled: bool,
    pub dry_run: bool,
    pub blacklist: Vec<BlacklistRule>,
    pub custom_whitelist: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessActionEntry {
    pub pid: u32,
    pub name: String,
    pub executable: Option<String>,
    pub bundle_id: Option<String>,
    pub reason: String,
    pub category: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessGuardReport {
    pub timestamp_ms: u64,
    pub dry_run: bool,
    pub scanned_count: usize,
    pub closed: Vec<ProcessActionEntry>,
    pub protected_skipped: Vec<ProcessActionEntry>,
    pub failed: Vec<ProcessActionEntry>,
}

pub fn normalize_exe_name(raw: &str) -> String {
    let trimmed = raw.trim().to_ascii_lowercase();
    trimmed.strip_suffix(".exe").unwrap_or(&trimmed).to_string()
}

pub fn normalize_bundle_id(raw: &str) -> String {
    raw.trim().to_ascii_lowercase()
}

/// Reads CFBundleIdentifier from `Contents/Info.plist` when running inside a `.app/Contents/MacOS/` bundle.
pub fn extract_macos_bundle_id(exe_path: &Path) -> Option<String> {
    let macos_dir = exe_path.parent()?;
    if macos_dir.file_name()?.to_str()? != "MacOS" {
        return None;
    }
    let contents_dir = macos_dir.parent()?;
    if contents_dir.file_name()?.to_str()? != "Contents" {
        return None;
    }
    let bundle_dir = contents_dir.parent()?;
    let bundle_name = bundle_dir.file_name()?.to_str()?;
    if !bundle_name.ends_with(".app") {
        return None;
    }

    let plist_path = contents_dir.join("Info.plist");
    let plist_content = std::fs::read_to_string(plist_path).ok()?;
    parse_cf_bundle_identifier(&plist_content)
}

fn parse_cf_bundle_identifier(plist_xml: &str) -> Option<String> {
    let key_marker = "<key>CFBundleIdentifier</key>";
    let key_idx = plist_xml.find(key_marker)?;
    let after_key = &plist_xml[key_idx + key_marker.len()..];
    let start_tag = "<string>";
    let end_tag = "</string>";
    let start_idx = after_key.find(start_tag)? + start_tag.len();
    let rest = &after_key[start_idx..];
    let end_idx = rest.find(end_tag)?;
    let bundle_id = rest[..end_idx].trim();
    if bundle_id.is_empty() {
        None
    } else {
        Some(bundle_id.to_string())
    }
}

/// Evaluates Gate 1 (Immutable Core Protections) and Gate 2 (User Custom Whitelist).
/// Returns `(category, reason)` if the process is strictly protected and must never be terminated.
pub fn check_protected(
    exe_norm: &str,
    exe_path_str: Option<&str>,
    bundle_id: Option<&str>,
    custom_whitelist: &HashSet<String>,
) -> Option<(&'static str, String)> {
    if PROTECTED_OS_EXES.contains(&exe_norm) {
        return Some((
            "os_critical",
            "Dilindungi permanen: proses sistem operasi kritis".to_string(),
        ));
    }

    if let Some(path_str) = exe_path_str {
        let path_lower = path_str.to_ascii_lowercase();
        if PROTECTED_PATH_SEGMENTS
            .iter()
            .any(|seg| path_lower.contains(seg))
        {
            return Some((
                "os_path",
                "Dilindungi permanen: berada di direktori sistem terlindungi".to_string(),
            ));
        }
    }

    if PROTECTED_BANKING_EXES.contains(&exe_norm)
        || PROTECTED_BANKING_KEYWORDS
            .iter()
            .any(|kw| exe_norm.contains(kw))
        || bundle_id
            .map(|id| {
                let id_norm = normalize_bundle_id(id);
                PROTECTED_BANKING_KEYWORDS
                    .iter()
                    .any(|kw| id_norm.contains(kw))
            })
            .unwrap_or(false)
    {
        return Some((
            "banking_finance",
            "Dilindungi permanen: aplikasi perbankan, fintech, atau token keamanan".to_string(),
        ));
    }

    if PROTECTED_VPN_SECURITY_EXES.contains(&exe_norm) {
        return Some((
            "vpn_security",
            "Dilindungi permanen: VPN korporat, keamanan endpoint, atau terowongan terenkripsi"
                .to_string(),
        ));
    }

    let bundle_norm = bundle_id.map(normalize_bundle_id);
    if PROTECTED_BROWSER_EXES.contains(&exe_norm)
        || bundle_norm
            .as_deref()
            .map(|id| PROTECTED_BROWSER_BUNDLE_IDS.contains(&id))
            .unwrap_or(false)
    {
        return Some((
            "browser_tls",
            "Dilindungi permanen: browser web (melindungi sesi Internet Banking TLS)".to_string(),
        ));
    }

    if custom_whitelist.contains(exe_norm)
        || bundle_norm
            .as_deref()
            .map(|id| custom_whitelist.contains(id))
            .unwrap_or(false)
    {
        return Some((
            "custom_whitelist",
            "Dilindungi oleh daftar Whitelist kustom pengguna".to_string(),
        ));
    }

    None
}

/// Evaluates Gate 3 (Explicit Blacklist Match — Default-Deny).
pub fn match_blacklist<'a>(
    exe_norm: &str,
    bundle_id: Option<&str>,
    blacklist: &'a [BlacklistRule],
) -> Option<&'a BlacklistRule> {
    let bundle_norm = bundle_id.map(normalize_bundle_id);

    for rule in blacklist {
        if !rule.enabled {
            continue;
        }
        let exe_matched = rule
            .executables
            .iter()
            .any(|candidate| normalize_exe_name(candidate) == exe_norm);
        if exe_matched {
            return Some(rule);
        }

        if let Some(ref b_norm) = bundle_norm {
            let bundle_matched = rule
                .bundle_ids
                .iter()
                .any(|candidate| normalize_bundle_id(candidate) == *b_norm);
            if bundle_matched {
                return Some(rule);
            }
        }
    }

    None
}

fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn build_custom_whitelist_set(entries: &[String]) -> HashSet<String> {
    let mut set = HashSet::new();
    for entry in entries {
        let exe = normalize_exe_name(entry);
        if !exe.is_empty() {
            set.insert(exe);
        }
        let bundle = normalize_bundle_id(entry);
        if !bundle.is_empty() {
            set.insert(bundle);
        }
    }
    set
}

fn is_notable_protected_category(category: &str) -> bool {
    matches!(
        category,
        "banking_finance" | "vpn_security" | "browser_tls" | "custom_whitelist"
    )
}

/// Executes the Security-First 5-Gate Process Evaluation & Termination Pipeline.
pub fn evaluate_and_enforce(request: ProcessGuardRequest) -> ProcessGuardReport {
    let mut sys = System::new();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing()
            .with_exe(UpdateKind::Always)
            .with_user(UpdateKind::Always),
    );

    let self_pid = Pid::from_u32(std::process::id());
    let current_uid = sys.process(self_pid).and_then(|p| p.user_id());
    let custom_whitelist = build_custom_whitelist_set(&request.custom_whitelist);

    let mut scanned_count = 0usize;
    let mut closed = Vec::new();
    let mut protected_skipped = Vec::new();
    let mut failed = Vec::new();
    let mut seen_protected_keys = HashSet::new();

    #[cfg(unix)]
    struct PendingTermination {
        pid: Pid,
        name: String,
        executable: Option<String>,
        bundle_id: Option<String>,
        reason: String,
        category: String,
    }
    #[cfg(unix)]
    let mut unix_pending: Vec<PendingTermination> = Vec::new();

    for (&pid, process) in sys.processes() {
        scanned_count += 1;

        // Gate 0: Never touch self, kernel/system low PIDs, or processes owned by other users.
        if pid == self_pid || pid.as_u32() <= 4 {
            continue;
        }
        if current_uid.is_some() && process.user_id() != current_uid {
            continue;
        }

        let proc_name_raw = process.name().to_string_lossy().to_string();
        let exe_path = process.exe();
        let exe_path_str = exe_path.map(|p| p.to_string_lossy().to_string());
        let exe_for_match = exe_path
            .and_then(|p| p.file_name())
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_else(|| proc_name_raw.clone());
        let exe_norm = normalize_exe_name(&exe_for_match);
        let bundle_id = exe_path.and_then(extract_macos_bundle_id);

        // Gate 1 & Gate 2: Immutable Protections & User Custom Whitelist.
        if let Some((category, reason)) = check_protected(
            &exe_norm,
            exe_path_str.as_deref(),
            bundle_id.as_deref(),
            &custom_whitelist,
        ) {
            if is_notable_protected_category(category)
                && protected_skipped.len() < MAX_PROTECTED_LOG_ENTRIES
                && seen_protected_keys.insert(format!("{}:{}", category, exe_norm))
            {
                protected_skipped.push(ProcessActionEntry {
                    pid: pid.as_u32(),
                    name: proc_name_raw,
                    executable: exe_path_str,
                    bundle_id,
                    reason,
                    category: category.to_string(),
                    status: "protected".to_string(),
                });
            }
            continue;
        }

        // Gate 3: Default-Deny — only act on explicitly enabled blacklist matches.
        let Some(matched_rule) =
            match_blacklist(&exe_norm, bundle_id.as_deref(), &request.blacklist)
        else {
            continue;
        };

        let reason = format!("Cocok dengan aturan distraksi: {}", matched_rule.name);

        // Gate 4: Dry-run simulation vs controlled termination.
        if !request.enabled || request.dry_run {
            closed.push(ProcessActionEntry {
                pid: pid.as_u32(),
                name: proc_name_raw,
                executable: exe_path_str,
                bundle_id,
                reason,
                category: matched_rule.category.clone(),
                status: "would_close".to_string(),
            });
            continue;
        }

        #[cfg(unix)]
        {
            match process.kill_with(Signal::Term) {
                Some(true) => {
                    unix_pending.push(PendingTermination {
                        pid,
                        name: proc_name_raw,
                        executable: exe_path_str,
                        bundle_id,
                        reason,
                        category: matched_rule.category.clone(),
                    });
                }
                _ => {
                    failed.push(ProcessActionEntry {
                        pid: pid.as_u32(),
                        name: proc_name_raw,
                        executable: exe_path_str,
                        bundle_id,
                        reason,
                        category: matched_rule.category.clone(),
                        status: "access_denied_or_exited".to_string(),
                    });
                }
            }
        }

        #[cfg(windows)]
        {
            if process.kill() {
                closed.push(ProcessActionEntry {
                    pid: pid.as_u32(),
                    name: proc_name_raw,
                    executable: exe_path_str,
                    bundle_id,
                    reason,
                    category: matched_rule.category.clone(),
                    status: "closed".to_string(),
                });
            } else {
                failed.push(ProcessActionEntry {
                    pid: pid.as_u32(),
                    name: proc_name_raw,
                    executable: exe_path_str,
                    bundle_id,
                    reason,
                    category: matched_rule.category.clone(),
                    status: "access_denied_or_exited".to_string(),
                });
            }
        }
    }

    #[cfg(unix)]
    if !unix_pending.is_empty() {
        std::thread::sleep(std::time::Duration::from_millis(300));
        let pids: Vec<Pid> = unix_pending.iter().map(|entry| entry.pid).collect();
        sys.refresh_processes_specifics(
            ProcessesToUpdate::Some(&pids),
            true,
            ProcessRefreshKind::nothing(),
        );

        for pending in unix_pending {
            if let Some(proc_still_alive) = sys.process(pending.pid) {
                let _ = proc_still_alive.kill();
            }
            closed.push(ProcessActionEntry {
                pid: pending.pid.as_u32(),
                name: pending.name,
                executable: pending.executable,
                bundle_id: pending.bundle_id,
                reason: pending.reason,
                category: pending.category,
                status: "closed".to_string(),
            });
        }
    }

    ProcessGuardReport {
        timestamp_ms: current_timestamp_ms(),
        dry_run: !request.enabled || request.dry_run,
        scanned_count,
        closed,
        protected_skipped,
        failed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_rule(id: &str, exes: &[&str], bundles: &[&str]) -> BlacklistRule {
        BlacklistRule {
            id: id.to_string(),
            name: id.to_string(),
            category: "social_media".to_string(),
            executables: exes.iter().map(|s| s.to_string()).collect(),
            bundle_ids: bundles.iter().map(|s| s.to_string()).collect(),
            enabled: true,
        }
    }

    #[test]
    fn immutable_protection_blocks_banking_browsers_vpn_and_os_even_if_blacklisted() {
        let empty_custom = HashSet::new();
        let hostile_blacklist = vec![
            sample_rule("bank", &["klikbca.exe", "brimo", "mybank-desktop"], &[]),
            sample_rule("browser", &["chrome.exe"], &["com.apple.safari"]),
            sample_rule("vpn", &["openvpn.exe", "wireguard"], &[]),
            sample_rule("os", &["lsass.exe", "explorer.exe"], &[]),
        ];

        for (exe, path, bundle) in [
            ("klikbca", Some("C:\\Program Files\\BCA\\klikbca.exe"), None),
            ("brimo", None, None),
            ("mybank-desktop", None, None),
            ("chrome", Some("C:\\Program Files\\Google\\Chrome\\chrome.exe"), None),
            ("safari", Some("/Applications/Safari.app/Contents/MacOS/Safari"), Some("com.apple.Safari")),
            ("openvpn", None, None),
            ("lsass", Some("C:\\Windows\\System32\\lsass.exe"), None),
            ("explorer", Some("C:\\Windows\\explorer.exe"), None),
        ] {
            let protected = check_protected(exe, path, bundle, &empty_custom);
            assert!(
                protected.is_some(),
                "Expected {exe} to be immutably protected regardless of blacklist"
            );
            // Pipeline evaluates check_protected before match_blacklist; verify the rule itself would have matched otherwise.
            assert!(
                match_blacklist(exe, bundle, &hostile_blacklist).is_some()
                    || exe == "safari",
                "Test setup sanity check for {exe}"
            );
        }
    }

    #[test]
    fn custom_whitelist_overrides_blacklist() {
        let custom = build_custom_whitelist_set(&[
            "Discord.exe".to_string(),
            "com.tinyspeck.slackmacgap".to_string(),
        ]);

        assert!(check_protected("discord", None, None, &custom).is_some());
        assert!(
            check_protected("slack", None, Some("com.tinyspeck.slackmacgap"), &custom).is_some()
        );
    }

    #[test]
    fn blacklist_matches_normalized_exe_and_bundle_id_default_deny() {
        let rules = vec![
            sample_rule("instagram", &["Instagram.exe"], &["com.burbn.instagram"]),
            BlacklistRule {
                id: "disabled-app".to_string(),
                name: "Disabled".to_string(),
                category: "gaming".to_string(),
                executables: vec!["steam".to_string()],
                bundle_ids: vec![],
                enabled: false,
            },
        ];

        assert!(match_blacklist("instagram", None, &rules).is_some());
        assert!(match_blacklist("unknown-exe", Some("com.burbn.instagram"), &rules).is_some());
        assert!(match_blacklist("steam", None, &rules).is_none());
        assert!(match_blacklist("notepad", None, &rules).is_none());
    }

    #[test]
    fn extract_macos_bundle_id_reads_info_plist() {
        let unique = format!(
            "shalatguard_test_{}_{}",
            std::process::id(),
            current_timestamp_ms()
        );
        let base_dir = std::env::temp_dir().join(unique);
        let macos_dir = base_dir.join("Example.app").join("Contents").join("MacOS");
        std::fs::create_dir_all(&macos_dir).expect("create temp bundle dir");

        let plist_path = base_dir
            .join("Example.app")
            .join("Contents")
            .join("Info.plist");
        let plist_xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
    <key>CFBundleName</key>
    <string>Example</string>
    <key>CFBundleIdentifier</key>
    <string>com.example.distraction</string>
</dict>
</plist>"#;
        std::fs::write(&plist_path, plist_xml).expect("write Info.plist");

        let exe_path = macos_dir.join("Example");
        let extracted = extract_macos_bundle_id(&exe_path);
        assert_eq!(extracted.as_deref(), Some("com.example.distraction"));

        let _ = std::fs::remove_dir_all(&base_dir);
    }
}
