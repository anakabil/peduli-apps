# PEDULI Apps

Pelaporan Bahaya dan Upaya Pengendalian, layanan berlangganan (SaaS) Nusa Safety untuk banyak organisasi. Aplikasi web progresif (PWA) yang dapat dipasang di smartphone maupun digunakan di laptop, dengan alur lapor, verifikasi, keputusan, perbaikan, dan penutupan, lengkap dengan sistem poin, katalog reward, konsultasi K3, dan dashboard statistik yang dapat diekspor ke PDF, PowerPoint, dan CSV.

Developed by Nusa Safety (PT. Nusa Rendra Jayatama).

## Model layanan (multi-organisasi)

Pola pendaftaran mengikuti NSCAS (Nusa Safety Culture Assessment System):

| Pihak | Cara masuk | Wewenang |
| --- | --- | --- |
| Pengelola sistem (Nusa Safety) | Surel dan kata sandi | Konsol `/operator`: membuat organisasi pelanggan dan Admin pertamanya, mengubah data, logo, status langganan, menghapus organisasi, mengundang pengelola sistem lain, dan membuka organisasi mana pun untuk melihat datanya (tercatat di jejak audit organisasi itu). |
| Admin organisasi | Surel dan kata sandi | Mengundang pengguna organisasinya sendiri, mengatur area, hadiah, pengaturan alur, dan data uji. |
| Pengguna organisasi | Surel dan kata sandi | Sesuai peran: Direksi, Manager, Superintendent, Pengawas. |
| Pengunjung demo | Akun Google | Mendapat organisasi demo pribadi berisi area, akun peran contoh, dan katalog hadiah; dapat berganti peran lewat pita demo. Organisasi demo dihapus otomatis setelah 14 hari. Surel yang terdaftar di organisasi pelanggan tidak dapat masuk lewat Google. |

Akun dibuat lewat undangan surel: tautan sekali pakai berlaku 72 jam untuk membuat kata sandi (minimal 10 karakter, huruf dan angka). Lupa kata sandi mengirim tautan berlaku 60 menit. Hanya hash token yang disimpan; pengelola tidak pernah melihat kata sandi. Lima kali salah kata sandi dalam 15 menit mengunci sementara akun itu. Bila server surel belum diatur, tautan undangan ditampilkan kepada pengelola untuk disampaikan sendiri.

Isolasi data: setiap tabel data memiliki `organizationId`, dan setiap kueri dibatasi organisasi aktif dari `requireUser().orgId` (`src/lib/session.ts`). Data organisasi lain diperlakukan tidak ada (404). Nomor laporan `PDL-YYYYMM-NNNN`, kode area, dan NIK unik per organisasi. Uji `tests/tenant.mjs` memeriksa batas ini.

## Ringkasan fitur

| Modul | Keterangan |
| --- | --- |
| PWA | Tawaran pasang ke layar utama saat pertama membuka di smartphone, ikon aplikasi, mode luring (laporan disimpan di perangkat dan dikirim otomatis saat sinyal kembali). |
| Lapor bahaya | Foto langsung dari kamera (dikompresi di perangkat), koordinat GPS dan akurasinya, cap waktu server, kategori, risiko awal, uraian, usulan perbaikan. Lokasi di luar radius area ditandai untuk ditinjau. |
| Jalur A | Laporan Pengawas diverifikasi Superintendent (valid, revisi, tolak), lalu diputuskan Manager. |
| Jalur B | Laporan Superintendent, Manager, dan Direksi langsung ke Manager. Laporan Manager ditinjau Manager lain. |
| Keputusan Manager | Setujui atau tolak, penanggung jawab, sumber daya (tenaga, biaya, material), target selesai, hierarki pengendalian (ISO 45001:2018 klausul 8.1.2). |
| Perbaikan dan penutupan | Pembaruan progres dengan foto bukti, pengajuan penutupan, verifikasi hasil, ketepatan waktu tercatat. |
| Poin dan reward | Poin diberikan setelah laporan terverifikasi. Level Perunggu, Perak, Emas. Katalog hadiah dan penukaran diproses admin. |
| Statistik | KPI, tren 12 bulan, sebaran risiko, peta panas area dan kategori, umur tindak lanjut, pelapor teratas. Ekspor PDF, PPTX, CSV dengan nama dan logo organisasi. |
| Administrasi | Pengguna (undangan surel), area kerja, katalog reward, penukaran poin, pengaturan alur per organisasi, jejak audit, audit acak laporan. |
| Pengingat otomatis | `/api/cron/pengingat` harian: pengingat batas waktu per organisasi dan penghapusan organisasi demo kedaluwarsa. |

## Teknologi

Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Prisma 6 dengan PostgreSQL, Auth.js 5 (surel dan kata sandi dengan hash scrypt, Google untuk demo), Nodemailer (SMTP), Chart.js, jsPDF, pptxgenjs, Playwright untuk uji ujung ke ujung.

## Menjalankan secara lokal

Memerlukan PostgreSQL.

```bash
npm install
cp .env.example .env         # isi DATABASE_URL dan AUTH_SECRET
npm run db:deploy            # migrasi; membuat organisasi operator Nusa Safety (org_operator)
npm run db:seed              # organisasi contoh "PT Contoh Industri" dengan akun peran dan laporan contoh
npm run dev                  # http://localhost:3000
```

Seed membuat akun `admin@demo.peduli.local`, `direksi@`, `manager@`, `superintendent@`, `pengawas@` (domain `demo.peduli.local`) dan pengelola sistem `pengelola@nusasafety.local`, semuanya dengan kata sandi `PeduliUji2026` (ubah lewat `SEED_PASSWORD`). Seed menolak berjalan di produksi.

## Produksi (VPS Hostinger Jakarta dengan Coolify)

Aplikasi dibangun dari `Dockerfile` (keluaran standalone Next.js). Saat kontainer mulai, `scripts/migrate.mjs` menjalankan migrasi lalu server berjalan di port 3000 dengan pemeriksaan kesehatan `/api/health`. Basis data PostgreSQL 17 privat di server yang sama dengan cadangan harian.

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | ya | URL PostgreSQL internal, misal dengan `?connection_limit=10` |
| `AUTH_SECRET` | ya | string acak minimal 32 karakter |
| `AUTH_URL` | ya | alamat aplikasi, dipakai pada tautan surel, misal `https://peduli.nusasafety.co.id` |
| `AUTH_TRUST_HOST` | ya | `true` di belakang proksi Coolify |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | disarankan | server surel (Hostinger Mail: `smtp.hostinger.com`, port 465). Tanpa ini undangan tidak terkirim dan Lupa kata sandi tidak berfungsi. |
| `MAIL_FROM` | opsional | pengirim, misal `PEDULI Apps <admin@nusasafety.co.id>` |
| `DEMO_MODE` | opsional | `true` untuk membuka demo lewat Google |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | untuk demo | Google OAuth, redirect URI `https://DOMAIN/api/auth/callback/google` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | opsional | One Tap untuk demo di smartphone (dibaca saat build) |
| `CRON_SECRET` | ya | rahasia pemanggilan `/api/cron/pengingat` (tugas terjadwal Coolify pukul 08.00 WIB) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | opsional | kunci Web Push; tanpa keduanya dibuat otomatis dan disimpan di basis data |

Pengelola sistem pertama dibuat dari dalam kontainer; skrip mencetak tautan sekali pakai untuk membuat kata sandi:

```bash
node scripts/create-admin.mjs reza@nusasafety.co.id "Nama Lengkap"
```

Foto disimpan di basis data (dikompresi di perangkat, maksimal 2 MB per foto, hanya JPEG, PNG, WebP). Untuk skala penuh, foto dapat dipindahkan ke penyimpanan objek tanpa mengubah alur.

## Notifikasi ponsel

Notifikasi dikirim melalui Web Push ke aplikasi yang terpasang di ponsel, juga saat aplikasi tertutup.

1. Pengguna mengaktifkan notifikasi di Profil (atau dari ajakan di Beranda) pada setiap perangkat.
2. Di iPhone, PEDULI harus ditambahkan ke Layar Utama terlebih dahulu (iOS 16.4 atau lebih baru).
3. Admin atau Manager memilih jenis notifikasi yang dikirim di Pengaturan alur, kartu Notifikasi ponsel.
4. Setiap pengguna dapat mematikan jenis tertentu untuk dirinya di Profil.
5. Saat keluar, perangkat dilepas dari akun agar notifikasi tidak sampai ke pengguna berikutnya.

Uji otomatis dengan layanan push tiruan: jalankan server dengan `NODE_TLS_REJECT_UNAUTHORIZED=0`, lalu `PUSH_CERT_DIR=<folder cert.pem dan key.pem> node tests/push.mjs`.

## Pembersihan data uji coba

Sebelum uji coba lapangan, Admin organisasi membuka Pengaturan alur, Data uji coba (`/admin/data-uji`). Halaman ini menampilkan jumlah data uji organisasi itu yang akan dihapus dan meminta konfirmasi; data organisasi lain tidak tersentuh.

## Uji ujung ke ujung

Setelah `npm run db:seed`, dengan server berjalan di `http://localhost:3000` tanpa SMTP:

```bash
npm run test:e2e            # alur kerja lengkap (47 pemeriksaan)
node tests/tenant.mjs       # isolasi organisasi, undangan, kata sandi, nonaktif dan hapus organisasi (27 pemeriksaan)
```

Skenario: Pengawas melapor dengan foto dan GPS, Superintendent memverifikasi, Manager memutuskan, perbaikan dan penutupan, poin dan penukaran, pemrosesan admin, ekspor PDF, PPTX, CSV, endpoint pengingat dengan rahasia, lima pengiriman bersamaan memperoleh nomor unik, pengiriman ulang antrean luring tidak menggandakan laporan, dan berkas non-gambar ditolak.

## Audit integritas data

`npm run db:audit` menjalankan 29 pemeriksaan invarian hanya-baca terhadap basis data (memakai `DIRECT_URL`, `DATABASE_URL`, atau `POSTGRES_URL`), misalnya kecocokan poin laporan dengan buku poin, konsistensi status dengan stempel waktu dan jejak event, nomor laporan unik, saldo tidak negatif, serta susunan atasan tanpa siklus. Perintah keluar dengan kode 1 bila ada pelanggaran, sehingga dapat dipakai di CI atau dijalankan berkala terhadap produksi:

```bash
vercel env pull .env.production.local
DATABASE_URL="<nilai DATABASE_URL produksi>" npm run db:audit
```

Prinsip integritas yang dijaga kode:

- Setiap perubahan status laporan, jejak event, foto perbaikan, dan poin ditulis dalam satu transaksi dengan prasyarat status, sehingga tidak ada perubahan setengah jadi.
- Nomor laporan berasal dari pencacah atomik per bulan WIB; pengiriman ulang dari antrean luring dikunci oleh kolom unik `clientId` per pelapor.
- Poin hanya untuk peran yang berhak, diberikan sekali per laporan, dicabut bila laporan ganda atau tidak benar; level dihitung dari poin diperoleh bersih, bukan dari pengembalian penukaran.
- Penukaran mengunci baris pengguna sehingga saldo tidak dapat dibelanjakan dua kali.
- Aturan siapa yang boleh memverifikasi didefinisikan sekali dan dipakai bersama oleh antrean, hak lihat, notifikasi, dan pengingat.

## Struktur

```
prisma/              skema, migrasi PostgreSQL, seed
scripts/migrate.mjs  memilih URL koneksi dan menjalankan prisma migrate deploy saat build
src/app/masuk        halaman masuk (Google, One Tap, demo)
src/app/(app)        halaman beraut: beranda, lapor, laporan, verifikasi, keputusan,
                     tindak-lanjut, poin, statistik, admin, notifikasi, profil, panduan
src/app/api          laporan (unggah), foto, cron pengingat, auth
src/lib              konstanta domain, alur kerja, poin, statistik, pengaturan
src/components       UI, kerangka tata letak, PWA, grafik
public/sw.js         service worker (cache app shell dan halaman luring)
```

## Acuan

Undang-Undang Nomor 1 Tahun 1970 tentang Keselamatan Kerja. Peraturan Pemerintah Nomor 50 Tahun 2012 tentang Penerapan SMK3. ISO 45001:2018. Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.
