# Spesifikasi Teknis & Arsitektur: ShalatGuard Desktop (v1.3.0)

Dokumen ini menjelaskan arsitektur **ShalatGuard Desktop v1.3.0** — aplikasi desktop berbasis **Tauri v2 + Rust + React** yang menggunakan pendekatan **Zero-Touch Fullscreen Desktop Lock**: mengunci seluruh tampilan desktop di semua monitor secara otomatis saat waktu shalat hampir tiba tanpa memindai atau menghentikan proses latar belakang apa pun.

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
    A["Master Clock (Tick 1 detik + Wake-from-Sleep Resync)"] --> B["Hitung Jadwal Harian<br/>Hybrid: Aladhan API (method=20) ±30m Sanity Guard<br/>Fallback: Offline adhan (Fajar 20° / Isya 18°) + Ihtiyat"]
    B --> C{"Apakah now dalam jendela<br/>[WaktuShalat - 1 menit, lockEndTime)?"}
    C -- "Tidak / Sudah Selesai / Jeda Darurat 5 mnt" --> A
    C -- "Ya (Aktif)" --> D["Panggil Tauri Command: lock_screen"]
    D --> E["Jendela Utama: show, unminimize, skip_taskbar(true),<br/>always_on_top(true), fullscreen(true), set_focus()"]
    E --> F["Monitor Sekunder: Buat Window lock-overlay-*<br/>Fullscreen & Always-on-Top di Setiap Monitor"]
    F --> G{"Pengguna Mencoba Pindah Fokus<br/>atau Tekan Alt+F4?"}
    G -- "CloseRequested saat terkunci" --> H["api.prevent_close()"]
    G -- "Focused(false) saat terkunci" --> I["Re-assert always_on_top, fullscreen, set_focus()"]
    G -- "Akses Darurat (≥40 char + 15 dtk)" --> J["unlock_screen + Jeda 5 Menit"]
    G -- "Durasi Shalat Berakhir" --> K["unlock_screen + Tandai Window Selesai"]
```

---

## 3. Keamanan Instalasi & Pembaruan Otomatis

* **Instalasi Per-User (NSIS / MSI):** Diinstal di ruang pengguna standar (`%LocalAppData%\Programs\ShalatGuard Desktop`) tanpa eskalasi Administrator.
* **Auto-Update Discovery (`src/utils/updater.ts`):** Saat diluncurkan (atau lewat tombol **Cek Pembaruan**), aplikasi memeriksa `https://api.github.com/repos/kubukubukuku-max/Sholat_guard_dekstop/releases/latest` dan membandingkan versi terpasang dengan *tag* rilis terbaru untuk mengarahkan pengguna langsung ke aset `.exe` / `.msi` resmi.
