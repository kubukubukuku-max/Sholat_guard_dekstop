# Spesifikasi Teknis & Arsitektur Keamanan: ShalatGuard Desktop (v1.2.0)

Dokumen ini merupakan cetak biru arsitektur resmi untuk **ShalatGuard Desktop** — aplikasi desktop lintas platform (*Windows, macOS, Linux*) yang mengintegrasikan deteksi waktu shalat presisi tinggi dengan **Security-First Process Guard** untuk menutup aplikasi pengalih perhatian secara terkendali tanpa menyentuh atau mengganggu integritas sesi perbankan, VPN perusahaan, maupun proses sistem kritis.

---

## 1. Rekomendasi Tech Stack & Justifikasi Arsitektur

Aplikasi ini menggunakan arsitektur **Tauri v2 (Rust Core + React/TypeScript UI)** yang sudah diadopsi oleh repositori `ShalatGuard Desktop`.

### Matriks Perbandingan Stack

| Kriteria | **Tauri v2 + Rust (Direkomendasikan & Diimplementasikan)** | Python (PyQt/PyInstaller) | C++ (Qt/Win32) / Electron |
| :--- | :--- | :--- | :--- |
| **Keamanan Memori & Isolasi** | Memory-safe tanpa *garbage collector* (`#![forbid(unsafe_code)]` pada modul *process guard*). | Aman di level bytecode, namun rentan manipulasi DLL/loader saat dikemas. | C++ raw rentan *buffer overflow*; Electron membawa runtime Chromium + Node penuh ke proses utama. |
| **Deteksi False-Positive Antivirus (EDR/SmartScreen)** | **Rendah** (binari native terkompilasi statis tanpa *self-extracting unpacker*). | **Tinggi** (PyInstaller/Nuitka sering memicu heuristik malware karena pola *bootloader unpacking*). | Sedang–Tinggi (C++ tanpa *code signing* sering ditandai; Electron berukuran sangat besar). |
| **Inspeksi & Terminasi Proses Lintas Platform** | Crate `sysinfo` (v0.33) membaca metadata publik OS secara aman (`ProcessRefreshKind` minimal tanpa membaca memori/environment). | `psutil` butuh bundler C-extension dan membesarkan ukuran distribusi. | Harus menulis wrapper terpisah per OS (`CreateToolhelp32Snapshot`, `libproc`, `/proc`). |
| **Jejak Memori & Ukuran Installer** | ~8–15 MB installer, konsumsi RAM sangat ringan saat berjalan di *System Tray*. | 60–150 MB karena membundel interpreter Python. | Electron: 120–200+ MB; RAM tinggi. |
| **Kesiapan API Jadwal Shalat** | Hybrid: `fetch` HTTPS ke **Aladhan API (`method=20` Kemenag RI)** + *fallback* kalkulasi astronomis offline (`adhan`). | Memerlukan bundel `requests`/`certifi` tambahan. | Harus mengemas TLS stack atau library astronomi manual. |

### Komponen Stack Terimplementasi

1. **Core Native Backend (`src-tauri/Cargo.toml`)**:
   - **Tauri v2** (`tauri` + `tauri-plugin-opener`): Manajemen jendela multi-monitor *always-on-top*, *System Tray*, dan batas kapabilitas IPC (`src-tauri/capabilities/default.json`).
   - **Rust `sysinfo` v0.33 (`src-tauri/src/process_guard.rs`)**: Pembacaan metadata proses secara selektif (`with_exe(UpdateKind::Always)` dan `with_user(UpdateKind::Always)` saja — **tidak pernah** membaca *environment variables*, *command line secrets*, atau *virtual memory*).
   - **Zero `unsafe` & Zero Shell Spawning**: Penutupan proses dilakukan langsung melalui API OS terenkapsulasi (`sysinfo::Process::kill_with` / `kill`) tanpa memanggil `cmd.exe`, `powershell.exe`, `taskkill.exe`, atau `sh`.
2. **Frontend & Mesin Jadwal Shalat (`src/`)**:
   - **React 19 + TypeScript + Tailwind CSS v4**: Antarmuka pengaturan *Whitelist/Blacklist*, mode *Dry-Run Audit*, dan layar penguncian multi-monitor.
   - **Hybrid Prayer Engine (`src/utils/prayerApi.ts` + `src/utils/prayerEngine.ts`)**: Sinkronisasi harian Aladhan API (Metode Kemenag RI, `method=20`) dengan validasi *sanity drift* $\pm 30$ menit dan *fallback* otomatis ke mesin astronomis offline `adhan` (Fajar $20^\circ$, Isya $18^\circ$, Mazhab Syafi'i).

---

## 2. Arsitektur Deteksi Waktu Shalat & Diagram Alur Logika

### A. Arsitektur Deteksi Waktu Shalat (Hybrid & Resilien)

1. **Resolusi Lokasi & Zona Waktu**:
   - Koordinat diambil dari preset kota Indonesia, pemilih peta interaktif (*Leaflet*), URL Google Maps, atau input manual (`latitude`, `longitude`).
   - Zona waktu otomatis dipetakan ke `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), `Asia/Jayapura` (WIT), atau zona sistem lokal di luar Indonesia.
2. **Sinkronisasi Hybrid Aladhan API + Fallback Offline (`fetchAladhanKemenagTimings`)**:
   - Pada mode `hybrid`, saat tanggal berganti atau koordinat berubah, aplikasi memanggil `https://api.aladhan.com/v1/timings/{DD-MM-YYYY}?latitude=...&longitude=...&method=20` dengan batas waktu (*timeout*) **5 detik**.
   - **Sanity Guard Anti-Spoofing**: Setiap waktu yang diterima dari API harus berurutan naik (`Fajr < Dhuhr < Asr < Maghrib < Isha`) dan berada dalam rentang **$\pm 30$ menit** terhadap perhitungan astronomis lokal `adhan`. Jika menyimpang atau jaringan terputus, aplikasi secara senyap kembali menggunakan kalkulasi offline Kemenag RI.
   - Hasil yang valid di-cache per hari dan koordinat di `localStorage` (`shalatguard.aladhanCache.v1`).
3. **Pemicu Otomatisasi (`T-60s` Pre-Lock & Wake Resync)**:
   - Master clock mengevaluasi jendela `[waktuShalat + ihtiyat - 1 menit, lockTrigger + durationMinutes)`.
   - Event `visibilitychange` dan `focus` memicu sinkronisasi jam segera setelah komputer bangun dari mode *Sleep/Hibernate*.
   - Saat jendela aktif terdeteksi (dan tidak dalam jeda darurat 5 menit), aplikasi secara atomik:
     1. Mengunci layar utama dan seluruh monitor sekunder (`lock_screen`).
     2. Memanggil `enforce_process_guard` bila fitur *Process Guard* diaktifkan.

### B. Diagram Alur Logika: Process Monitoring & Termination (Security-First)

Pendekatan inti menggunakan prinsip **Whitelist-First, Default-Deny**: proses apa pun yang tidak dikenali **tidak akan pernah disentuh**, dan aplikasi perbankan/browser/VPN/OS **dikunci permanen di kode Rust** sehingga tidak dapat dimasukkan ke *Blacklist* dari UI maupun file konfigurasi.

```mermaid
flowchart TD
    A["Pemicu: Waktu Shalat T-60s ATAU Audit Dry-Run"] --> B["Kumpulkan Snapshot Proses via sysinfo 0.33<br/>Hanya metadata EXE & UID (Tanpa Memori/Cmdline/Env)"]
    B --> C{"Gate 0: Filter Sesi & PID<br/>PID == self_pid ATAU PID <= 4 ATAU UID != User Aktif?"}
    C -- "Ya (Milik SYSTEM/Root/User Lain)" --> Z1["Abaikan Total (Zero Touch)"]
    C -- "Tidak (Proses Milik User Aktif)" --> D["Normalisasi Nama EXE (.exe stripped, lowercase)<br/>& Ekstrak macOS CFBundleIdentifier dari Info.plist"]
    D --> E{"Gate 1: Immutable Core Whitelist<br/>(Hardcoded di Rust — Tidak Bisa Di-override)<br/>OS Kritis / Perbankan / Browser Web / VPN / Antivirus / Token?"}
    E -- "Ya (Terlindungi Permanen)" --> F["Catat di protectedSkipped<br/>Jangan Pernah Kirim Sinyal"]
    E -- "Tidak" --> G{"Gate 2: User Custom Whitelist<br/>Cocok dengan Whitelist Kustom Pengguna?"}
    G -- "Ya" --> F
    G -- "Tidak" --> H{"Gate 3: Blacklist Eksplisit (Default-Deny)<br/>Cocok Persis dengan Rule Aktif via EXE atau Bundle ID?"}
    H -- "Tidak Cocok (Aplikasi Kerja/Tidak Dikenal)" --> Z2["Abaikan (Default-Deny Aman)"]
    H -- "Ya (Target Distraksi)" --> I{"Gate 4: Mode Eksekusi<br/>enabled == false ATAU dryRun == true?"}
    I -- "Ya (Simulasi / Audit)" --> J["Catat sebagai would_close<br/>Tanpa Sinyal OS"]
    I -- "Tidak (Enforce Aktif)" --> K{"Platform OS?"}
    K -- "macOS / Linux (Unix)" --> L["Kirim SIGTERM (Graceful Close)<br/>Tunggu 300ms untuk Simpan State Aplikasi"]
    L --> M{"Proses Masih Hidup?"}
    M -- "Ya" --> N["Kirim SIGKILL Terkontrol"]
    M -- "Tidak" --> O["Catat Status: closed"]
    N --> O
    K -- "Windows" --> P["Kirim Terminasi Terkontrol (TerminateProcess User-Space)"]
    P --> Q{"Berhasil?"}
    Q -- "Ya" --> O
    Q -- "Gagal (Elevated/Exited)" --> R["Catat di failed (access_denied_or_exited)<br/>Jangan Eskalasi Hak Akses"]
    F --> S["Kembalikan ProcessGuardReport Terstruktur ke UI"]
    J --> S
    O --> S
    R --> S
```

---

## 3. Daftar Klasifikasi Aplikasi (Distraction Blacklist vs. Protected Whitelist)

### A. Aplikasi Pengalih Perhatian (Blacklist — Terkontrol)

Proses dalam daftar ini hanya ditutup apabila aturan kategorinya diaktifkan oleh pengguna dan lulus seluruh gerbang proteksi (*Gate 0–3*).

| Aplikasi | Kategori | Windows Executable | macOS Bundle ID (`CFBundleIdentifier`) | Linux Binary | Status Default |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Instagram Desktop / PWA** | Media Sosial | `instagram.exe`, `instagram-desktop.exe` | `com.burbn.instagram`, `com.instagram.desktop` | `instagram` | **Aktif** |
| **TikTok Desktop** | Media Sosial | `tiktok.exe`, `tiktok-live-studio.exe` | `com.zhiliaoapp.musically`, `com.tiktok.desktop` | `tiktok` | **Aktif** |
| **X / Twitter Desktop** | Media Sosial | `twitter.exe`, `x.exe` | `com.twitter.twitter-mac` | `twitter`, `x` | **Aktif** |
| **Threads Desktop** | Media Sosial | `threads.exe` | `com.burbn.threads` | `threads` | **Aktif** |
| **Facebook Messenger** | Media Sosial | `messenger.exe` | `com.facebook.archon` | `messenger` | **Aktif** |
| **Spotify** | Hiburan & Streaming | `spotify.exe` | `com.spotify.client` | `spotify` | **Aktif** |
| **Netflix Desktop** | Hiburan & Streaming | `netflix.exe` | `com.netflix.netflix` | `netflix` | **Aktif** |
| **Twitch Desktop** | Hiburan & Streaming | `twitch.exe`, `twitchui.exe` | `tv.twitch.desktop` | `twitch` | **Aktif** |
| **Discord** | Game & Komunitas | `discord.exe`, `discordptb.exe`, `discordcanary.exe` | `com.hnc.discord` | `discord` | **Aktif** |
| **Steam Client** | Game & Launcher | `steam.exe`, `steamwebhelper.exe` | `com.valvesoftware.steam` | `steam` | **Aktif** |
| **Epic Games Launcher** | Game & Launcher | `epicgameslauncher.exe` | `com.epicgames.epicgameslauncher` | `epicgameslauncher` | **Aktif** |
| **Riot Client** | Game & Launcher | `riotclientservices.exe`, `riotclientux.exe` | `com.riotgames.riotgames.riotclient` | — | **Aktif** |
| **Roblox Player** | Game & Launcher | `robloxplayerbeta.exe` | `com.roblox.robloxplayer` | — | **Aktif** |
| **Telegram / WhatsApp / LINE** | Pesan Instan | `telegram.exe`, `whatsapp.exe`, `line.exe` | `ru.keepcoder.telegram`, `net.whatsapp.whatsapp`, `jp.naver.line.mac` | `telegram-desktop` | **Nonaktif (Opsional)** |

### B. Aplikasi & Proses Terlindungi Permanen (Immutable Whitelist)

Daftar di bawah ini **dikunci permanen di backend Rust (`src-tauri/src/process_guard.rs`)**. Upaya penambahan ke *Blacklist* dari UI maupun memodifikasi JSON penyimpanan akan ditolak dan dibersihkan otomatis.

| Kategori Perlindungan | Tujuan Keamanan Finansial & Sistem | Contoh Identifier / Executable / Bundle ID Terlindungi |
| :--- | :--- | :--- |
| **Perbankan, Fintech, Sekuritas & Token** | Mencegah putusnya sesi otentikasi transaksi, transfer, *crypto signing*, dan dongle PKCS#11. | `klikbca`, `mybca`, `brimo`, `livin`, `mandiri`, `bni`, `bsi`, `octoclicks`, `digibank`, `jenius`, `seabank`, `jago`, `bibit`, `stockbit`, `ipot`, `ajaib`, `pluang`, `bareksa`, `ledger-live`, `trezor-suite`, `exodus`, `electrum`, `gnucash`, `accurate`, `safenet`, `etoken`, `yubico`, `ykman`, serta kecocokan kata kunci (`bank`, `fintech`, `wallet`, `token`). |
| **Browser Web (Proteksi Sesi Internet Banking TLS)** | Banyak layanan *Internet Banking* (KlikBCA, Mandiri Bisnis/Kopra, BNI Direct, dll.) berjalan di browser menggunakan sesi TLS/mTLS. Menutup browser dapat merusak transaksi yang sedang berjalan. | `chrome`, `msedge`, `firefox`, `brave`, `safari`, `opera`, `arc`, `vivaldi`, `chromium`, `waterfox`, `librewolf` dan Bundle ID `com.google.chrome`, `com.microsoft.edgemac`, `org.mozilla.firefox`, `com.brave.browser`, `com.apple.safari`, `com.operasoftware.opera`. |
| **VPN Korporat, Zero-Trust & Remote Tunnel** | Menjaga terowongan enkripsi kantor/perbankan dan sesi RDP/SSH tetap utuh tanpa *tunnel drop*. | `openvpn`, `wireguard`, `tailscale`, `zerotier-one`, `nordvpn`, `protonvpn`, `cloudflare-warp`, `anyconnect`, `forticlient`, `globalprotect`, `pulsesecure`, `ivanti`, `zscaler`, `netskope`, `twingate`, `citrix`, `mstsc`, `ssh`, `ssh-agent`, `pageant`. |
| **Endpoint Security (AV/EDR) & Password Manager** | Melindungi integritas pertahanan sistem dan *vault* kredensial terenkripsi. | `msmpeng`, `nissrv`, `csfalconservice`, `crowdstrike`, `sentinelagent`, `avp`, `kaspersky`, `egui`, `ekrn`, `eset`, `bdagent`, `bitdefender`, `mbam`, `sophos`, `littlesnitch`, `lulu`, `keepass`, `keepassxc`, `1password`, `bitwarden`, `dashlane`, `lastpass`. |
| **Proses Sistem Operasi Kritis & Direktori Sistem** | Menjamin stabilitas kernel, *display compositor*, manajemen sesi, dan ShalatGuard sendiri. | `system`, `smss`, `csrss`, `wininit`, `winlogon`, `services`, `lsass`, `svchost`, `dwm`, `explorer`, `securityhealthservice`, `smartscreen`, `systemd`, `launchd`, `windowserver`, `loginwindow`, `finder`, `dock`, `xorg`, `xwayland`, `shalatguard-desktop`, plus jalur `C:\Windows\`, `\System32\`, `/System/`, `/usr/sbin/`. |

---

## 4. Protokol Keamanan Instalasi & Penanganan Error / Konflik Izin

### A. Protokol Keamanan Instalasi (Anti-Malware False Positive)

Mengapa aplikasi pengelola proses sering ditandai sebagai *Potentially Unwanted Application (PUA)* atau *Trojan Behavior* oleh EDR/Antivirus, dan bagaimana **ShalatGuard Desktop** mencegahnya:

1. **Prinsip Hak Akses Minimal (Least-Privilege User-Space Only)**:
   - Installer NSIS/MSI wajib menggunakan mode **Per-User Install** (`%LocalAppData%\Programs\ShalatGuard Desktop`) tanpa meminta eskalasi Administrator (UAC) saat instalasi maupun saat runtime.
   - Aplikasi **dilarang** mengaktifkan `SeDebugPrivilege`, memasang *kernel driver* (`.sys`), menyuntikkan DLL (`CreateRemoteThread` / `SetWindowsHookEx` global), atau membaca memori proses lain (`ReadProcessMemory`).
   - Saat memindai proses, aplikasi hanya meminta `ProcessRefreshKind::nothing().with_exe(UpdateKind::Always).with_user(UpdateKind::Always)` — tidak mengakses *environment block* maupun parameter *command line* yang sering memicu aturan deteksi *credential dumping* pada EDR.
2. **Tanpa Eksekusi Shell Anak (No Living-off-the-Land Binaries)**:
   - Banyak AV memblokir aplikasi yang memanggil `cmd.exe /c taskkill /F /IM ...` atau `powershell.exe` karena menyerupai skrip ransomware/malware. ShalatGuard berkomunikasi langsung melalui syscall user-space terkelola via `sysinfo`.
3. **Code Signing, Notarization & Verifikasi Integritas**:
   - **Windows**: Menandatangani installer `.exe` (NSIS), `.msi`, dan binary utama dengan sertifikat **Authenticode Code Signing (OV/EV / Azure Trusted Signing)** sebelum rilis publik agar reputasi **Microsoft SmartScreen** terbangun.
   - **macOS**: Menandatangani `.app` & `.dmg` dengan **Apple Developer ID Application** + mengaktifkan *Hardened Runtime* (`com.apple.security.automation.apple-events` hanya jika diperlukan) dan melewati **Apple Notarization** (`xcrun notarytool`).
   - **Checksums & Reproducible Builds**: Setiap rilis dibangun di GitHub Actions bersih (`windows-latest`) disertai file `SHA256SUMS.txt` sehingga pengguna/tim IT dapat memverifikasi integritas biner.
4. **Prosedur Pengajuan Whitelist Resmi (False-Positive Clearing)**:
   - Setiap build rilis baru dipindai melalui **VirusTotal** dan diajukan melalui portal **Microsoft Security Intelligence (Submit a file for malware analysis)** sebagai *Software Developer* sebelum disebarkan luas.

---

### B. Panduan Langkah-demi-Langkah Penanganan Error & Konflik Izin

#### Kasus 1: Peringatan Microsoft Defender SmartScreen ("Windows protected your PC") saat Instalasi
- **Penyebab**: Binary rilis baru belum memiliki sertifikat EV atau reputasi unduhan SmartScreen yang cukup.
- **Langkah Penanganan**:
  1. Verifikasi kecocokan hash `SHA-256` file installer terhadap rilis resmi di GitHub Releases.
  2. Pada dialog SmartScreen, klik **More info** lalu periksa nama *Publisher* dan file.
  3. Klik **Run anyway**.
  4. Untuk lingkungan kantor/enterprise, admin IT dapat menambahkan *hash certificate* atau *file hash* ke kebijakan **AppLocker / Windows Defender Application Control (WDAC)** tanpa menonaktifkan proteksi real-time.

#### Kasus 2: Windows Defender / Antivirus Korporat Memblokir atau Mengkarantina Saat Pemindaian Proses
- **Penyebab**: Kebijakan EDR ketat menandai aplikasi baru yang melakukan iterasi proses (`sysinfo`).
- **Langkah Penanganan**:
  1. Pastikan aplikasi diinstal di direktori standar pengguna (`%LocalAppData%\Programs\ShalatGuard Desktop`) dan **bukan** dijalankan dari folder sementara (`%TEMP%`).
  2. Aktifkan **Mode Simulasi (Dry-Run)** di menu *Pengaturan → Keamanan Proses* terlebih dahulu untuk memverifikasi perilaku audit tanpa sinyal terminasi.
  3. Jika dikarantina oleh EDR kantor, tim IT cukup menandatangani binary secara internal atau mengizinkan jalur eksekusi spesifik ShalatGuard — **jangan pernah** menonaktifkan Antivirus atau menambahkan pengecualian folder global seperti `Downloads`.

#### Kasus 3: Error `access_denied_or_exited` saat Menutup Aplikasi Distraksi di Windows
- **Penyebab**: Aplikasi target dijalankan dengan hak Administrator (*Elevated*), atau proses sudah menutup dirinya sendiri di antara waktu snapshot dan sinyal terminasi.
- **Langkah Penanganan (By Design)**:
  1. ShalatGuard **secara sengaja tidak melakukan eskalasi hak akses** (tidak meminta UAC), sehingga proses *Elevated* akan menghasilkan status `access_denied_or_exited` yang dicatat rapi di laporan audit.
  2. Jika aplikasi distraksi tersebut memang ingin ditutup otomatis, jalankan aplikasi distraksi tersebut dalam mode pengguna standar (non-Administrator).
  3. Aplikasi tetap melanjutkan penguncian layar penuh multi-monitor sehingga distraksi visual tetap tertahan.

#### Kasus 4: Konflik Izin atau Proteksi Sistem di macOS (Gatekeeper & Sandbox/TCC)
- **Penyebab**: macOS memblokir aplikasi yang belum dinotarized, atau membatasi sinyal antar-aplikasi.
- **Langkah Penanganan**:
  1. Jika muncul *"ShalatGuard cannot be opened because the developer cannot be verified"*, buka **System Settings → Privacy & Security**, gulir ke bawah, lalu klik **Open Anyway** (hanya untuk paket resmi yang terverifikasi hash-nya).
  2. Pembacaan `Contents/Info.plist` untuk mencocokkan `CFBundleIdentifier` bersifat *read-only* pada direktori `/Applications` yang dapat dibaca standar; aplikasi tidak meminta akses *Full Disk Access* ataupun *Accessibility Keystroke Logging*.

#### Kasus 5: Konflik Hak Akses atau Display Compositor di Linux (UID / AppArmor / Wayland)
- **Penyebab**: Proses milik user lain (`root`) terlindungi oleh isolasi UID kernel, atau kompositor Wayland membatasi penempatan jendela *always-on-top*.
- **Langkah Penanganan**:
  1. ShalatGuard memfilter `process.user_id() == current_uid` (Gate 0), sehingga tidak pernah mencoba mengirim `SIGTERM` ke layanan sistem `systemd`/`root`.
  2. Jika aplikasi distraksi dipasang via Snap/Flatpak dengan namespace berbeda, pastikan `executable` atau *wrapper binary* nama aslinya tercantum pada aturan Blacklist dan jalankan **Audit Proses (Dry-Run)** untuk memverifikasi pencocokan nama proses sebelum mengaktifkan mode enforce.

#### Kasus 6: Daftar Periksa Verifikasi Integritas Sesi Perbankan (Wajib Sebelum Produksi)
1. Buka **Pengaturan → Keamanan Proses & Perlindungan Perbankan**.
2. Aktifkan **Mode Simulasi (Dry-Run)** dan buka browser/aplikasi perbankan (mis. Chrome/Edge/KlikBCA/VPN kantor) bersamaan dengan aplikasi distraksi uji.
3. Klik **Audit Proses (Dry-Run)** dan pastikan:
   - Aplikasi perbankan, browser, dan VPN muncul di daftar **Aplikasi Kritis & Perbankan Dilewati (Aman)** atau diabaikan oleh Gate 0.
   - **Zero** aplikasi perbankan/VPN/browser muncul pada daftar **Target Distraksi Terdeteksi**.
4. Hanya setelah hasil audit sesuai, matikan mode *Dry-Run* jika ingin mengaktifkan penutupan proses otomatis.
