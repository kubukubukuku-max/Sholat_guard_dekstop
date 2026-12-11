# ShalatGuard Desktop

Aplikasi desktop minimalis yang otomatis mengunci seluruh layar desktop (*always-on-top full-screen lock*) di semua monitor saat waktu shalat tiba, membantu menjaga fokus ibadah tanpa menyentuh atau menutup aplikasi latar belakang apa pun (sehingga sesi perbankan, VPN, dan pekerjaan tetap aman sepenuhnya tanpa perlu konfigurasi Blacklist maupun Whitelist). Dibangun dengan **Tauri v2**, **Rust**, **React**, **TypeScript**, dan **Tailwind CSS**.

## Fitur Utama

* **Kunci Layar Total (Always-on-Top Fullscreen Multi-Monitor):** Mengunci layar secara penuh di seluruh monitor tepat 1 menit sebelum waktu shalat tiba menggunakan *background scheduler* native Rust 30-hari yang tersimpan di disk, Win32 `HWND_TOPMOST` + pengambilalihan fokus otomatis, menyembunyikan tombol taskbar, dan menahan tombol tutup (`Alt+F4`).
* **Auto-Start Windows ke System Tray:** Otomatis aktif saat login Windows (`--background`) agar jadwal shalat selalu terpantau sejak laptop menyala (dapat diatur di Pengaturan).
* **Zero-Touch terhadap Proses Latar Belakang:** Tidak memindai maupun menutup paksa aplikasi pihak ketiga apa pun — tidak memerlukan daftar Blacklist atau Whitelist, serta menjamin integritas sesi perbankan, VPN, dan sistem kritis tetap 100% utuh.
* **Jadwal Shalat Hybrid (Aladhan API + Fallback Offline Kemenag RI):** Sinkronisasi harian dengan **Aladhan API (`method=20`, Kemenag RI)** berdasarkan koordinat lokasi dengan validasi *sanity drift* $\pm 30$ menit, serta *fallback* otomatis ke perhitungan offline `adhan` (Fajar 20°, Isya 18°).
* **Kontrol per Waktu Shalat:** Sakelar ON/OFF, durasi blokir, dan koreksi *ihtiyat* terpisah untuk Subuh, Zuhur, Asar, Maghrib, dan Isya.
* **Akses Darurat Anti-Curang:** Untuk membuka kunci lebih awal, pengguna wajib mengetik alasan minimal 40 karakter (tanpa *paste*) dan menunggu hitung mundur 15 detik untuk jeda 5 menit.
* **Auto-Update Langsung di Dalam Aplikasi:** Mulai v1.4.0, klik **Update Sekarang** mengunduh installer langsung di dalam aplikasi (lengkap dengan *progress bar*), memverifikasi integritas **SHA-256** terhadap `SHA256SUMS.txt`, memasang pembaruan secara otomatis (`/P /UPDATE /R`), dan membuka ulang aplikasi tanpa diarahkan ke browser.
* **System Tray & Auto Dark/Light Mode:** Tetap berjalan ringan di latar belakang dengan palet warna hangat netral mengikuti tema sistem.

## Dokumentasi Arsitektur & Keamanan

Lihat spesifikasi teknis arsitektur v1.5.0 pada:
* [docs/TECHNICAL_SPECIFICATION.md](docs/TECHNICAL_SPECIFICATION.md)

## Cara Instalasi & Update (Windows)

1. Unduh file installer terbaru (`.exe` NSIS atau `.msi`) dari halaman **Releases**.
2. Jalankan file installer; jika muncul peringatan biru **Windows protected your PC (SmartScreen)**, klik **More info** → **Run anyway**.
3. Mulai versi **v1.4.0 ke atas**, klik **Update Sekarang** pada banner pembaruan atau menu **Pengaturan → Tentang & Pembaruan** untuk mengunduh, memverifikasi SHA-256, memasang, dan me-restart aplikasi secara otomatis di dalam aplikasi (pengguna v1.3.0 ke bawah cukup memperbarui ke v1.4.0 satu kali terakhir lewat installer).

## Teknologi

* **Desktop Framework:** Tauri v2 (Rust)
* **Frontend:** React, TypeScript, Vite, Tailwind CSS
* **Jadwal Shalat:** Aladhan API (`method=20`) + `adhan` (Offline Kemenag RI)
* **Build & Verifikasi Otomatis:** GitHub Actions (`windows-latest`)
