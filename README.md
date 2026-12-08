# ShalatGuard Desktop

Aplikasi desktop lintas platform (fokus utama Windows, mendukung arsitektur macOS & Linux) yang otomatis mengunci layar secara penuh (*full-screen lock*) saat waktu shalat tiba, dilengkapi **Security-First Process Guard** untuk menutup aplikasi distraksi secara aman tanpa mengganggu aplikasi perbankan maupun proses sistem kritis. Dibangun dengan **Tauri v2**, **Rust**, **React**, **TypeScript**, dan **Tailwind CSS**.

## Fitur Utama

* **Kunci Layar Total (Always-on-Top Fullscreen):** Mengunci layar secara penuh di semua monitor tepat 1 menit sebelum waktu shalat tiba dan menahan tombol tutup (`Alt+F4`).
* **Jadwal Shalat Hybrid (Aladhan API + Fallback Offline Kemenag RI):** Sinkronisasi harian dengan **Aladhan API (`method=20`, Kemenag RI)** berdasarkan koordinat lokasi dengan validasi *sanity drift* $\pm 30$ menit, serta *fallback* otomatis ke perhitungan offline `adhan` (Fajar 20°, Isya 18°).
* **Security-First Process Guard & Immutable Whitelist Perbankan:** Menutup aplikasi distraksi (media sosial, streaming, game) dengan kebijakan **Default-Deny** dan **Whitelist-First**. Aplikasi perbankan/fintech, browser web (proteksi sesi *Internet Banking* TLS), VPN perusahaan, antivirus/EDR, dan proses OS kritis **dikunci permanen di backend Rust** sehingga tidak pernah tersentuh.
* **Audit Proses (Mode Simulasi / Dry-Run):** Memindai proses berjalan secara aman tanpa mengirim sinyal terminasi untuk memverifikasi target sebelum fitur *auto-close* diaktifkan.
* **Kontrol per Waktu Shalat:** Sakelar ON/OFF, durasi blokir, dan koreksi *ihtiyat* terpisah untuk Subuh, Zuhur, Asar, Maghrib, dan Isya.
* **Akses Darurat Anti-Curang:** Untuk membuka kunci lebih awal, pengguna wajib mengetik alasan minimal 40 karakter (tanpa *paste*) dan menunggu hitung mundur 15 detik untuk jeda 5 menit.
* **System Tray & Auto Dark/Light Mode:** Tetap berjalan ringan di latar belakang dengan palet warna hangat netral mengikuti tema sistem.

## Dokumentasi Arsitektur & Keamanan

Lihat spesifikasi teknis lengkap (rekomendasi tech stack, diagram alur logika Mermaid, tabel klasifikasi aplikasi, dan protokol keamanan instalasi anti-false-positive) pada:
* [docs/TECHNICAL_SPECIFICATION.md](docs/TECHNICAL_SPECIFICATION.md)

## Cara Instalasi (Windows)

1. Buka tab **Actions** (atau halaman **Releases**) di repositori ini.
2. Unduh file installer terbaru (`.exe` NSIS atau `.msi`).
3. Ekstrak file `.zip` (jika dari *Artifacts*), lalu jalankan file installer.
4. Jika muncul peringatan biru **Windows protected your PC (SmartScreen)**, klik **More info** → **Run anyway**.

## Teknologi

* **Desktop Framework:** Tauri v2 (Rust + `sysinfo` v0.33)
* **Frontend:** React, TypeScript, Vite, Tailwind CSS
* **Jadwal Shalat:** Aladhan API (`method=20`) + `adhan` (Offline Kemenag RI)
* **Build & Verifikasi Otomatis:** GitHub Actions (`windows-latest`)
