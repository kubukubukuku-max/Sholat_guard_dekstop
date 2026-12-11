# Spesifikasi Teknis & Arsitektur: ShalatGuard Desktop (v1.5.0)

Dokumen ini menjelaskan arsitektur **ShalatGuard Desktop v1.5.0** — aplikasi desktop berbasis **Tauri v2 + Rust + React** yang menggunakan pendekatan **Zero-Touch Fullscreen Desktop Lock**, **Native Rust 30-Day Background Scheduler**, **Windows Auto-Start (`--background`)**, serta **Native Rust In-App Auto-Updater**.

---

## 1. Tech Stack & Prinsip Keamanan Sistem

| Komponen | Teknologi | Peran & Keunggulan Keamanan |
| :--- | :--- | :--- |
| **Desktop Shell** | **Tauri v2 (Rust)** | Mengelola jendela *always-on-top fullscreen*, overlay multi-monitor, fokus jendela, *System Tray*, dan penahanan `CloseRequested` (`Alt+F4`). |
| **Frontend UI** | **React 19 + TypeScript + Tailwind CSS v4** | Antarmuka jadwal shalat, pemilih lokasi/peta, *Lock Screen*, dan *Emergency Access*. |
| **Mesin Jadwal Shalat** | **Aladhan API (`method=20`) + `adhan`** | Sinkronisasi harian jadwal Kemenag RI via HTTPS dengan *sanity guard* $\pm 30$ menit serta *fallback* offline otomatis (Fajar $20^\circ$, Isya $18^\circ$). |
| **Proteksi Aplikasi Kritis** | **Zero-Touch Architecture** | Aplikasi **tidak** melakukan *process scanning*, **tidak** meminta hak Administrator/UAC, dan **tidak** pernah mengirim sinyal terminasi ke aplikasi perbankan, browser, VPN, maupun proses OS. |

### Mengapa Zero-Touch Fullscreen Lock (Tanpa Blacklist / Whitelist)?
1. **Keamanan Finansial Absolut:** Sesi *Internet Banking* (TLS/mTLS), *token hardware*, VPN perusahaan, dan transaksi yang sedang berjalan di latar belakang tidak pernah disentuh atau diputus koneksinya.
2. **Bebas Konflik Izin & False Positive Malware:** Karena aplikasi tidak memanggil API terminasi proses lintas-aplikasi maupun membaca daftar proses OS, risiko terdeteksi sebagai *Process Killer / PUA* oleh Windows Defender/EDR ditekan seminimal mungkin.
3. **Kesederhanaan Pengguna:** Pengguna tidak perlu mengelola daftar Blacklist/Whitelist secara manual — seluruh layar desktop terkunci merata saat sesi ibadah.

---

## 2. Alur Logika Deteksi Waktu Shalat & Penguncian Desktop

```mermaid
flowchart TD
    A["Native Rust Background Scheduler (Tick 1 detik + Cache Disk 30 Hari)"] --> B["Hitung Jadwal Harian 30 Hari ke Depan<br/>Hybrid: Aladhan API (method=20) ±30m Sanity Guard<br/>Fallback: Offline adhan (Fajar 20° / Isya 18°) + Ihtiyat"]
    B --> C{"Apakah now dalam jendela<br/>[WaktuShalat - 1 menit, lockEndTime)?"}
    C -- "Tidak / Sudah Selesai / Jeda Darurat 5 mnt" --> A
    C -- "Ya (Aktif)" --> D["Panggil apply_lock_screen di Main Thread + Emit prayer-lock-triggered"]
    D --> E["Jendela Utama: unminimize, show, set_fullscreen(true), skip_taskbar(true),<br/>set_always_on_top(true), Win32 HWND_TOPMOST + AttachThreadInput"]
    E --> F["Monitor Sekunder: Buat Window lock-overlay-*<br/>Fullscreen & Always-on-Top di Setiap Monitor"]
    F --> G{"Pengguna Mencoba Pindah Fokus<br/>atau Tekan Alt+F4?"}
    G -- "CloseRequested saat terkunci" --> H["api.prevent_close()"]
    G -- "Focused(false) / Tick 2 dtk saat terkunci" --> I["Re-assert fullscreen, HWND_TOPMOST, SetForegroundWindow"]
    G -- "Akses Darurat (≥40 char + 15 dtk)" --> J["unlock_screen + Jeda 5 Menit"]
    G -- "Durasi Shalat Berakhir (React / Rust Guard)" --> K["unlock_screen + Tandai Window Selesai"]
```

---

## 3. Keamanan Instalasi & Pembaruan Otomatis

* **Instalasi Per-User (NSIS / MSI):** Diinstal di ruang pengguna standar (`%LocalAppData%\Programs\ShalatGuard Desktop`) tanpa eskalasi Administrator.
* **Auto-Update Langsung di Dalam Aplikasi (`src-tauri/src/in_app_updater.rs` & `src/utils/updater.ts`):**
  1. Saat diluncurkan atau ketika tombol **Cek Pembaruan** ditekan, frontend memeriksa `https://api.github.com/repos/kubukubukuku-max/Sholat_guard_dekstop/releases/latest`.
  2. Ketika pengguna menekan **Update Sekarang**, backend Rust memvalidasi bahwa URL aset berasal dari `https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/download/`, lalu mengunduh file `.exe` langsung via HTTPS (`reqwest` + `rustls-tls`) sambil memancarkan event progres ke UI (`update-download-progress`).
  3. Backend menghitung digest **SHA-256** secara *streaming* dan memverifikasinya terhadap `SHA256SUMS.txt` dari rilis yang sama sebelum mengeksekusi installer NSIS dengan flag `/P /UPDATE /R` (pemasangan pasif dan restart otomatis).
