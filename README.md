# ShalatGuard Desktop

Aplikasi desktop Windows minimalis yang otomatis mengunci layar secara penuh (*full-screen lock*) saat waktu shalat tiba, membantu menjaga fokus ibadah tanpa distraksi. Dibangun dengan **Tauri v2**, **React**, **TypeScript**, dan **Tailwind CSS**.

## Fitur Utama

* **Kunci Layar Total (Always-on-Top Fullscreen):** Mengunci layar secara penuh tepat 1 menit sebelum waktu shalat tiba dan menahan tombol tutup (`Alt+F4`).
* **Jadwal Shalat Offline (Kemenag RI):** Perhitungan waktu shalat otomatis tanpa perlu internet (Fajr 20°, Isha 18°), lengkap dengan pilihan kota di Indonesia, input koordinat manual, serta koreksi *ihtiyat*.
* **Kontrol per Waktu Shalat:** Sakelar ON/OFF dan pengaturan durasi blokir terpisah untuk Subuh, Zuhur, Asar, Maghrib, dan Isya.
* **Akses Darurat Anti-Curang:** Untuk membuka kunci lebih awal, pengguna wajib mengetik alasan minimal 40 karakter (tanpa *paste*) dan menunggu hitung mundur 15 detik untuk jeda 5 menit.
* **System Tray:** Tetap berjalan ringan di latar belakang (pojok kanan bawah Windows) saat jendela ditutup.
* **Desain Minimalis & Auto Dark/Light Mode:** Palet warna hangat netral yang otomatis menyesuaikan tema sistem Windows.

## Cara Instalasi (Windows)

1. Buka tab **Actions** (atau halaman **Releases**) di repositori ini.
2. Unduh file installer terbaru (`.exe` NSIS atau `.msi`).
3. Ekstrak file `.zip` (jika dari *Artifacts*), lalu jalankan file installer.
4. Jika muncul peringatan biru **Windows protected your PC (SmartScreen)**, klik **More info** → **Run anyway**.

## Teknologi

* **Desktop Framework:** Tauri v2 (Rust)
* **Frontend:** React, TypeScript, Vite, Tailwind CSS
* **Jadwal Shalat:** `adhan`
* **Build Otomatis:** GitHub Actions (`windows-latest`)
