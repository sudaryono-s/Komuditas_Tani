# Panduan Pemasangan (bisa dari HP Android)

Tips: buka situs Firebase & Google Cloud di **Chrome → ⋮ → Situs desktop** agar semua menu terlihat.

## 1. Buat proyek Firebase (± 15 menit)
1. Buka **console.firebase.google.com** → **Buat proyek** → nama: `harga-tani-mlorah` (Analytics boleh dimatikan). Catat **Project ID**-nya (mis. `harga-tani-mlorah-1a2b3`).
2. **Build → Authentication → Mulai → Sign-in method → Email/Password → Aktifkan**.
3. **Build → Firestore Database → Buat database** → lokasi **asia-southeast2 (Jakarta)** → mode **production**.
4. **⚙️ Setelan proyek → Umum → Tambah aplikasi → Web (</>)** → nama bebas → salin isi `firebaseConfig`.
   Ubah ke format JSON (semua nama diberi tanda kutip), contoh:
   `{"apiKey":"AIza...","authDomain":"xxx.firebaseapp.com","projectId":"xxx","storageBucket":"xxx.appspot.com","messagingSenderId":"123","appId":"1:123:web:abc"}`
5. **Tambah aplikasi → Android** → nama paket: `id.mlorah.hargatani` → unduh **google-services.json** → di GitHub buka folder `config` → **Add file → Upload files** → pilih file itu → **Commit changes**.
6. **⚙️ Setelan proyek → Akun layanan → Buat kunci pribadi baru** → file JSON terunduh. Salin seluruh isinya.
7. Buka **console.cloud.google.com/iam-admin/iam** (pilih proyek yang sama) → cari akun `firebase-adminsdk-...` → ✏️ → tambah peran **Firebase Admin** dan **Service Usage Consumer** → Simpan.

Tidak perlu paket berbayar (Blaze). Semua otomatisasi berjalan di GitHub Actions.

## 2. Isi rahasia di GitHub
Repo **Komuditas_Tani → Settings → Secrets and variables → Actions → New repository secret**:

| Nama secret | Isi |
|---|---|
| `ADMIN_EMAIL` | Email admin (pemilik aplikasi) |
| `FIREBASE_PROJECT_ID` | Project ID dari langkah 1.1 |
| `FIREBASE_WEB_CONFIG` | JSON dari langkah 1.4 |
| `GOOGLE_SERVICES_JSON` | (opsional) isi google-services.json jika tidak diunggah ke folder `config` |
| `FIREBASE_SERVICE_ACCOUNT` | Isi JSON kunci akun layanan (langkah 1.6) |
| `BPS_API_KEY` | (opsional) kunci gratis dari webapi.bps.go.id |

Disarankan repo diset **Private** (Settings → General → Danger Zone → Change visibility).

## 3. Pasang database & buat APK
1. Tab **Actions → Deploy Firebase → Run workflow**. Tunggu centang hijau. (Ini memasang aturan keamanan, indeks, dan versi web di `https://<project-id>.web.app`.)
2. Tab **Actions → Build APK Android → Run workflow** (± 8 menit).
3. Buka halaman repo → **Releases** → unduh **HargaTaniMlorah.apk** → pasang (izinkan "instal aplikasi tidak dikenal" untuk Chrome).
4. Buka aplikasi → **Daftar akun baru** dengan email admin → buka email verifikasi → klik link → kembali ke aplikasi → **Coba lagi**. Izinkan notifikasi.

Versi baru: jalankan lagi workflow **Build APK Android**, lalu pasang APK baru di atas yang lama (data tidak hilang karena tersimpan di cloud).

## 4. Aktifkan pengambilan data otomatis
1. **Actions → Cek Endpoint Sumber Data → Run workflow**. Setelah selesai, buka hasilnya dan salin log/hasil-cek ke Claude.
   Alamat data situs Bapanas/PIHPS/Siskaperbapo **belum diverifikasi**; dari log itu alamat & kode di `scraper/sumber.config.json` disesuaikan, lalu `"aktif": true`.
2. **Actions → Ambil Data Historis (3 tahun) → Run workflow** (mulai `2023-12-01`). Bisa berjalan beberapa jam; boleh dijalankan per sumber.
3. Jadwal otomatis sudah aktif (workflow **Ambil Data Harga**):
   - 10:00 WIB ambil data harian · 15:00 WIB ulangi yang gagal → sisanya masuk menu **Perlu Diisi** + notifikasi
   - 16:00 WIB pengingat isi harga tengkulak · Senin 07:00 WIB ringkasan mingguan

Catatan: jadwal GitHub bisa terlambat 5–30 menit. GitHub menonaktifkan jadwal jika repo tidak ada perubahan selama 60 hari; aktifkan lagi lewat tab Actions bila muncul peringatan.

## 5. Menambah pengguna
Aplikasi → **Admin → Undang pengguna** → isi email & peran:
- **Viewer**: hanya melihat · **Entry**: melihat + isi harga tengkulak/manual · **Admin**: semua + kelola pengguna & acuan HPP/HAP.

Pengguna lalu memasang APK yang sama → **Daftar akun baru** dengan email yang diundang → verifikasi email → masuk. Admin bisa menonaktifkan pengguna kapan saja.

## 6. Kunci tanda tangan APK (opsional, disarankan)
Tanpa pengaturan, kunci APK dibuat otomatis dan disimpan di cache GitHub. Jika cache terhapus (tidak ada build > 7 hari), APK baru tidak bisa memperbarui yang lama: hapus aplikasi lama lalu pasang yang baru (data aman di cloud). Untuk kunci permanen, isi secret `KEYSTORE_BASE64` (file keystore dalam base64, alias `hargatani`) dan `KEYSTORE_PASSWORD`.
