# GELIS Digital — SMP Negeri 1 Banjarnegara

Website pendukung kegiatan kokurikuler **GELIS (Gerakan Literasi)**: laporan rangkuman buku digital + tes kecepatan membaca.

Dibangun untuk lomba inovasi sekolah. Stack: **Cloudflare Pages + Workers + D1** (serverless, gratis).

> ⚠️ **Penting:** Aplikasi TIDAK menyediakan ebook. Siswa membaca **buku fisik**, lalu menulis rangkuman beserta identitas buku.

## Fitur

**Siswa**
- Daftar/login (username + password)
- Beranda: statistik pribadi (jumlah buku, rangkuman, hasil tes terakhir)
- Buku Saya: tambah/edit/hapus identitas buku (sekali input, dipakai ulang)
- Isi Rangkuman: pilih buku (identitas tampil otomatis), halaman, tanggal, isi min. 30 kata + penghitung kata
- Riwayat Rangkuman: status "Belum dinilai" / nilai + catatan guru; belum dinilai bisa diedit/dihapus
- Tes Kecepatan Membaca: teks 282 kata (5 kata/baris, scroll-snap, IntersectionObserver), timer, 3 soal pemahaman → KPM, pemahaman, KEM, kategori
- Riwayat Tes

**Guru (akun dibuat manual — tidak ada pendaftaran guru)**
- Dasbor rekap per kelas: jumlah siswa, siswa aktif, rangkuman belum dinilai, rata-rata KPM
- Daftar siswa per kelas (urut nama/no absen)
- Detail siswa → beri nilai (0-100) + catatan
- Rekap tes kecepatan membaca + rata-rata per kelas
- Ekspor CSV (rangkuman & tes)

## Arsitektur

```
gelis-digital/
├── db/
│   └── migration.sql      # Skema database + seed akun guru
├── worker/
│   ├── index.js           # Backend API (Cloudflare Worker)
│   └── wrangler.toml      # Konfigurasi + binding D1
└── frontend/
    ├── index.html         # SPA (hash routing)
    ├── app.js             # Semua logika frontend
    ├── style.css          # Desain (mobile-first)
    └── logo-sekolah.png   # Placeholder — GANTI dengan logo asli
```

- **Frontend:** Cloudflare Pages (`gelis-digital.pages.dev`)
- **Backend:** Cloudflare Workers (`gelis-worker.*.workers.dev`)
- **Database:** Cloudflare D1 (SQLite). RLS (Row Level Security) tidak tersedia di D1, diganti *enforcement* kepemilikan data di kode Worker — setiap query siswa dipaksa memakai `user_id` dari session.

## Cara Setup (dari nol)

### 1. Prasyarat
- Akun [Cloudflare](https://dash.cloudflare.com) (gratis)
- Node.js + wrangler: `npm install -g wrangler`
- Login: `wrangler login`

### 2. Buat database D1
```bash
cd worker
wrangler d1 create gelis-db
# Salin database_id dari output, tempel ke wrangler.toml
```

### 3. Jalankan migrasi
```bash
wrangler d1 execute gelis-db --remote --file=../db/migration.sql
```

### 4. Deploy backend
```bash
wrangler deploy
# Catat URL worker, misal: https://gelis-worker.hamkavanderwijck.workers.dev
```

### 5. Atur URL backend di frontend
Edit `frontend/app.js`:
```js
const API_BASE = 'https://gelis-worker.hamkavanderwijck.workers.dev';
```

### 6. Deploy frontend
```bash
cd ../frontend
wrangler pages project create gelis-digital --production-branch=main   # sekali saja
wrangler pages deploy . --project-name=gelis-digital
```

## Akun Guru

Seed dibuat di `db/migration.sql`:

| Username | Password awal | Role |
|----------|---------------|------|
| `guru`   | `gelis2026`   | guru |

**Ganti password guru** (PBKDF2, format `pbkdf2$salt$hash`):

1. Generate hash baru (Node):
```bash
node -e "
const {webcrypto}=require('crypto');
const salt=crypto.getRandomValues(new Uint8Array(16));
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
(async()=>{const k=await webcrypto.subtle.importKey('raw',new TextEncoder().encode('PASSWORD_BARU'),'PBKDF2',false,['deriveBits']);
const h=await webcrypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},k,256);
console.log('pbkdf2\$'+hex(salt)+'\$'+hex(h));})();
"
```
> Catatan: jalankan dari Node REPL/file, bukan `-e` inline (variabel `crypto` global).

2. Update di database:
```bash
wrangler d1 execute gelis-db --remote --command="UPDATE profiles SET password_hash='pbkdf2\$SALT\$HASH' WHERE username='guru';"
```

## Ganti Logo

Timpa file `frontend/logo-sekolah.png` dengan logo asli (persegi, PNG, ~256px). Redeploy frontend.

## Keamanan (pengganti RLS)

- Session: cookie `HttpOnly` + tabel `sessions` (expiry 30 hari)
- Password: PBKDF2 100.000 iterasi SHA-256
- Setiap query siswa WAJIB memakai `user_id` dari session (bukan dari input)
- Siswa hanya bisa SELECT/INSERT/UPDATE/DELETE baris miliknya
- Kolom penilaian (`nilai`, `catatan_guru`, `dinilai_oleh`, `dinilai_at`) hanya bisa diubah guru
- Rangkuman yang sudah dinilai tidak bisa diedit/dihapus siswa

## Rumus Tes Kecepatan Membaca

- `kata` = 282 (diverifikasi di kode; error muncul jika berbeda)
- `kpm` = kata ÷ (detik ÷ 60)
- `pemahaman` = (benar ÷ 3) × 100
- `kem` = kpm × pemahaman ÷ 100
- Kategori: <200 "Di bawah patokan", 200–250 "Sesuai patokan", >250 "Di atas patokan"
- Pemahaman ≥70% dianggap baik
- Waktu <30 detik → tes **tidak valid** (tetap disimpan, ditandai `valid=0`)
- Satu siswa boleh mengulang; **semua percobaan disimpan**

## Checklist Uji Manual

- [ ] Siswa daftar → login
- [ ] Tambah buku (validasi tahun 4 digit)
- [ ] Isi rangkuman (validasi min 30 kata, halaman ke ≥ dari)
- [ ] Tes kecepatan membaca → hasil masuk database
- [ ] Login guru → beri nilai → status berubah
- [ ] Ekspor CSV rangkuman & tes
- [ ] Uji RLS: siswa A tidak bisa melihat/mengubah data siswa B