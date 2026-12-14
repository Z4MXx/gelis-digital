-- ============================================================
-- GELIS Digital — Migrasi Database (Cloudflare D1)
-- SMP Negeri 1 Banjarnegara
-- Catatan: D1 (SQLite) tidak punya Row Level Security bawaan.
-- Enforce kepemilikan data dilakukan di kode Worker (lihat index.js).
-- ============================================================

-- ---------- PROFILES (siswa & guru) ----------
CREATE TABLE IF NOT EXISTS profiles (
  id            TEXT PRIMARY KEY,              -- uuid
  nama          TEXT NOT NULL,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,                 -- format: pbkdf2$salt$hash
  kelas         TEXT,                          -- contoh: "VIII A" (siswa), NULL untuk guru
  no_absen      TEXT,                          -- contoh: "01" (siswa), NULL untuk guru
  role          TEXT NOT NULL DEFAULT 'siswa' CHECK (role IN ('siswa','guru')),
  created_at    TEXT DEFAULT (datetime('now'))
);

-- ---------- BUKU ----------
CREATE TABLE IF NOT EXISTS buku (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  judul        TEXT NOT NULL,
  pengarang    TEXT NOT NULL,
  penerbit     TEXT NOT NULL,
  kota_terbit  TEXT NOT NULL,
  tahun_terbit INTEGER NOT NULL,
  created_at   TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
);

-- ---------- RANGKUMAN ----------
CREATE TABLE IF NOT EXISTS rangkuman (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  buku_id      TEXT NOT NULL,
  halaman_dari INTEGER NOT NULL,
  halaman_ke   INTEGER NOT NULL,
  tanggal      TEXT NOT NULL,                  -- YYYY-MM-DD
  isi          TEXT NOT NULL,
  nilai        INTEGER,                        -- 0-100, NULL = belum dinilai
  catatan_guru TEXT,
  dinilai_oleh TEXT,
  dinilai_at   TEXT,
  created_at   TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (buku_id) REFERENCES buku(id) ON DELETE RESTRICT
);

-- ---------- TES KECEPATAN MEMBACA ----------
CREATE TABLE IF NOT EXISTS tes_kecepatan (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  kata       INTEGER NOT NULL,                 -- 282
  detik      REAL NOT NULL,
  kpm        REAL NOT NULL,
  benar      INTEGER NOT NULL,                 -- 0-3
  pemahaman  REAL NOT NULL,                    -- 0-100
  kem        REAL NOT NULL,
  valid      INTEGER NOT NULL DEFAULT 1,       -- 1 valid, 0 tidak valid (<30 detik)
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
);

-- ---------- SESSIONS (login) ----------
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
);

-- ============================================================
-- SEED: akun guru (SATU-SATUNYA data contoh; siswa/buku/rangkuman
-- tidak di-seed karena dipakai untuk penelitian asli)
-- Password default: gelis2026  ->  ganti setelah login pertama
-- ============================================================
INSERT INTO profiles (id, nama, username, password_hash, kelas, no_absen, role)
VALUES (
  'guru-0001',
  'Guru GELIS',
  'guru',
  'pbkdf2$327e8236ba71fe4fe969f31b4ee53fed$32f7710463d810467377b1ad7d42dce6c3897ccbc7ff9c48c845a5df356c67e7',
  NULL,
  NULL,
  'guru'
)
ON CONFLICT (username) DO NOTHING;

-- Index untuk performa query guru
CREATE INDEX IF NOT EXISTS idx_buku_user ON buku(user_id);
CREATE INDEX IF NOT EXISTS idx_rangkuman_user ON rangkuman(user_id);
CREATE INDEX IF NOT EXISTS idx_rangkuman_buku ON rangkuman(buku_id);
CREATE INDEX IF NOT EXISTS idx_tes_user ON tes_kecepatan(user_id);