# Monitor Harga Tani – Desa Mlorah, Rejoso, Nganjuk

Aplikasi Android + web untuk memantau harga **gabah (GKP/GKG), bawang merah, dan cabai** (rawit merah/hijau, merah keriting, merah besar) di:
Desa Mlorah (3 tengkulak) · Kab. Nganjuk · Madiun · Kediri · Jombang · Probolinggo · Surabaya · Malang · Brebes (Jateng, pembanding) · Jawa Timur · Nasional.

**Pemasangan: lihat [PANDUAN.md](PANDUAN.md).**

## Fitur
- Beranda harga terbaru + perubahan harian & mingguan, kartu "harga beli tertinggi" antar tengkulak
- Tren harian (7 hari–3 tahun) & mingguan (4–156 minggu), rata-rata bergerak 7 hari, garis acuan HPP/HAP
- Pola musiman (bulan yang sama antar tahun), perbandingan harga tengkulak vs pasar, tabel antar kota
- Input harga tengkulak (harian/mingguan) & input manual pengganti saat pengambilan otomatis gagal; bisa offline
- Pengguna berperan Admin / Entry / Viewer, undangan lewat email
- Notifikasi HP: ringkasan harian, lonjakan harga, di bawah HPP/di atas HAP, data perlu diisi, pengingat tengkulak, ringkasan mingguan

## Arsitektur
| Bagian | Teknologi |
|---|---|
| Database & login | Firebase Firestore + Authentication (paket gratis) |
| Notifikasi | Firebase Cloud Messaging |
| Pengambil data terjadwal & historis | Node.js di GitHub Actions (`scraper/`) |
| Aplikasi | Vite + Chart.js (`src/`), dibungkus Capacitor menjadi APK oleh GitHub Actions |
| Konfigurasi | `shared/katalog.json` (komoditas, wilayah, acuan), `scraper/sumber.config.json` (alamat sumber data) |

## Sumber data
Panel Harga Badan Pangan Nasional · PIHPS Bank Indonesia · SISKAPERBAPO Disperindag Jatim · BPS (bulanan) · input tengkulak desa.
Setiap harga menyimpan sumber, level (produsen/grosir/konsumen/tengkulak), dan metode (otomatis/manual).

## Struktur data Firestore
- `harga/{sumber~komoditas~level~wilayah~YYYY-MM}`: `h` = {tanggal: harga}, `m` = {tanggal: metode}
- `mingguan/{seri~YYYY}`: `w` = {"YYYY-Www": {a, mn, mx, n, chg}}
- `terbaru/{seri}`: harga terakhir + % perubahan harian/mingguan
- `entri/`: log semua input tengkulak & manual · `status/{tanggal}`: status pengambilan per sumber/wilayah
- `users/`, `undangan/`, `config/app`

## Uji lokal
`VITE_EMULATOR=1` menghubungkan aplikasi ke Firebase Emulator (auth :9099, firestore :8080); scraper otomatis memakai emulator jika `FIRESTORE_EMULATOR_HOST` di-set.
