/**
 * GELIS Digital — Backend (Cloudflare Worker + D1)
 * SMP Negeri 1 Banjarnegara
 *
 * Auth: username + password (PBKDF2), session cookie HttpOnly.
 * Keamanan data: karena D1 tidak punya RLS, setiap query dipaksa
 * menyertakan user_id dari session (lihat requireUser / requireGuru).
 */

const SESSION_DAYS = 30;
const COOKIE_NAME = 'gelis_session';
const ALLOWED_ORIGINS = [
  'https://gelis-digital.pages.dev',
  'http://localhost:8787',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

export default {
  async fetch(request, env) {
    // Preflight CORS
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const db = env.DB;
    const routes = getRoutes(db, env);
    const cors = corsHeaders(request);

    try {
      let response;

      if (path === '/api/auth/register' && request.method === 'POST') {
        response = await routes.register(request);
      } else if (path === '/api/auth/login' && request.method === 'POST') {
        response = await routes.login(request);
      } else if (path === '/api/auth/logout' && request.method === 'POST') {
        response = await routes.logout(request);
      } else if (path === '/api/me' && request.method === 'GET') {
        response = await routes.me(request);
      } else if (path === '/api/buku' && request.method === 'GET') {
        response = await routes.listBuku(request);
      } else if (path === '/api/buku' && request.method === 'POST') {
        response = await routes.createBuku(request);
      } else if (path.match(/^\/api\/buku\/[\w-]+$/) && request.method === 'PUT') {
        response = await routes.updateBuku(request, path.split('/')[3]);
      } else if (path.match(/^\/api\/buku\/[\w-]+$/) && request.method === 'DELETE') {
        response = await routes.deleteBuku(request, path.split('/')[3]);
      } else if (path === '/api/rangkuman' && request.method === 'GET') {
        response = await routes.listRangkuman(request);
      } else if (path === '/api/rangkuman' && request.method === 'POST') {
        response = await routes.createRangkuman(request);
      } else if (path.match(/^\/api\/rangkuman\/[\w-]+$/) && request.method === 'PUT') {
        response = await routes.updateRangkuman(request, path.split('/')[3]);
      } else if (path.match(/^\/api\/rangkuman\/[\w-]+$/) && request.method === 'DELETE') {
        response = await routes.deleteRangkuman(request, path.split('/')[3]);
      } else if (path === '/api/tes' && request.method === 'GET') {
        response = await routes.listTes(request);
      } else if (path === '/api/tes' && request.method === 'POST') {
        response = await routes.createTes(request);
      } else if (path === '/api/guru/dashboard' && request.method === 'GET') {
        response = await routes.guruDashboard(request);
      } else if (path === '/api/guru/siswa' && request.method === 'GET') {
        response = await routes.guruListSiswa(request);
      } else if (path.match(/^\/api\/guru\/siswa\/[\w-]+$/) && request.method === 'GET') {
        response = await routes.guruDetailSiswa(request, path.split('/')[4]);
      } else if (path.match(/^\/api\/guru\/siswa\/[\w-]+$/) && request.method === 'DELETE') {
        response = await routes.guruHapusSiswa(request, path.split('/')[4]);
      } else if (path.match(/^\/api\/guru\/rangkuman\/[\w-]+\/nilai$/) && request.method === 'POST') {
        response = await routes.guruNilai(request, path.split('/')[4]);
      } else if (path === '/api/guru/rekap-tes' && request.method === 'GET') {
        response = await routes.guruRekapTes(request);
      } else if (path === '/api/guru/export/rangkuman' && request.method === 'GET') {
        response = await routes.guruExportRangkuman(request);
      } else if (path === '/api/guru/export/tes' && request.method === 'GET') {
        response = await routes.guruExportTes(request);
      } else {
        response = json({ error: 'Endpoint tidak ditemukan' }, 404);
      }

      // Tambahkan CORS headers ke semua response
      const headers = new Headers(response.headers);
      Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
      return new Response(response.body, { status: response.status, headers });
    } catch (err) {
      console.error('ERROR:', err);
      if (err instanceof ApiError) {
        return json({ error: err.message }, err.status, cors);
      }
      return json({ error: 'Terjadi kesalahan server. Coba lagi nanti.' }, 500, cors);
    }
  },
};

/* ============================================================
   HELPER
   ============================================================ */

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError('Format data tidak valid', 400);
  }
}

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// ---------- Password (PBKDF2 via WebCrypto) ----------
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial, 256
  );
  return `pbkdf2$${bufToHex(salt)}$${bufToHex(bits)}`;
}

async function verifyPassword(password, stored) {
  try {
    const [, saltHex, hashHex] = stored.split('$');
    const salt = hexToBuf(saltHex);
    const keyMaterial = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial, 256
    );
    return bufToHex(bits) === hashHex;
  } catch {
    return false;
  }
}

function bufToHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBuf(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(hex.substr(i * 2, 2), 16);
  return arr;
}

// ---------- Session ----------
function parseCookies(request) {
  const header = request.headers.get('Cookie') || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function sessionCookie(token, maxAgeSeconds) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=None; Secure; Max-Age=${maxAgeSeconds}`;
}

async function getSessionUser(request, db) {
  const cookies = parseCookies(request);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;

  const session = await db.prepare(
    `SELECT s.user_id, s.expires_at, p.* FROM sessions s
     JOIN profiles p ON p.id = s.user_id
     WHERE s.token = ?`
  ).bind(token).first();

  if (!session) return null;

  // Session expired?
  const exp = new Date(session.expires_at).getTime();
  if (!exp || exp < Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return null;
  }

  return {
    id: session.id,
    nama: session.nama,
    username: session.username,
    kelas: session.kelas,
    no_absen: session.no_absen,
    role: session.role,
  };
}

async function requireUser(request, db) {
  const user = await getSessionUser(request, db);
  if (!user) throw new ApiError('Sesi berakhir. Silakan login kembali.', 401);
  return user;
}

async function requireGuru(request, db) {
  const user = await requireUser(request, db);
  if (user.role !== 'guru') throw new ApiError('Akses khusus guru.', 403);
  return user;
}

// ---------- Validasi ----------
function validateBuku(b) {
  const fields = ['judul', 'pengarang', 'penerbit', 'kota_terbit'];
  for (const f of fields) {
    if (!b[f] || String(b[f]).trim().length === 0) throw new ApiError('Semua identitas buku wajib diisi.');
  }
  const tahun = Number(b.tahun_terbit);
  if (!Number.isInteger(tahun) || tahun < 1000 || tahun > 9999) {
    throw new ApiError('Tahun terbit harus 4 digit angka.');
  }
  return {
    judul: String(b.judul).trim(),
    pengarang: String(b.pengarang).trim(),
    penerbit: String(b.penerbit).trim(),
    kota_terbit: String(b.kota_terbit).trim(),
    tahun_terbit: tahun,
  };
}

function validateRangkuman(r) {
  const dari = Number(r.halaman_dari);
  const ke = Number(r.halaman_ke);
  if (!Number.isInteger(dari) || dari < 1) throw new ApiError('Halaman awal harus angka positif.');
  if (!Number.isInteger(ke) || ke < 1) throw new ApiError('Halaman akhir harus angka positif.');
  if (ke < dari) throw new ApiError('Halaman akhir tidak boleh kurang dari halaman awal.');
  const isi = String(r.isi || '').trim();
  const kata = isi.split(/\s+/).filter(Boolean).length;
  if (kata < 30) throw new ApiError(`Rangkuman minimal 30 kata. Sekarang ${kata} kata.`);
  if (!r.buku_id) throw new ApiError('Pilih buku terlebih dahulu.');
  if (!r.tanggal) throw new ApiError('Tanggal wajib diisi.');
  return { halaman_dari: dari, halaman_ke: ke, isi, tanggal: r.tanggal, buku_id: r.buku_id };
}

function validateTes(t) {
  const detik = Number(t.detik);
  if (!(detik > 0)) throw new ApiError('Waktu tidak valid.');
  const benar = Number(t.benar);
  if (!Number.isInteger(benar) || benar < 0 || benar > 3) throw new ApiError('Jawaban benar tidak valid.');
  const kata = Number(t.kata) || 282;
  const kpm = Math.round((kata / (detik / 60)) * 10) / 10;
  const pemahaman = Math.round((benar / 3) * 100);
  const kem = Math.round(kpm * (pemahaman / 100) * 10) / 10;
  const valid = detik >= 30 ? 1 : 0;
  return { kata, detik, kpm, benar, pemahaman, kem, valid };
}

/* ============================================================
   ROUTES
   ============================================================ */

function getRoutes(db) {
  return {
    /* ---------- AUTH ---------- */

    async register(request) {
      const body = await readJson(request);
      const { nama, kelas, no_absen, username, password } = body;

      if (!nama || !String(nama).trim()) throw new ApiError('Nama lengkap wajib diisi.');
      if (!kelas || !String(kelas).trim()) throw new ApiError('Kelas wajib diisi.');
      if (!no_absen || !String(no_absen).trim()) throw new ApiError('Nomor absen wajib diisi.');
      if (!username || !String(username).trim() || !/^[a-zA-Z0-9._-]{3,20}$/.test(username)) {
        throw new ApiError('Username 3-20 karakter (huruf, angka, titik, garis bawah).');
      }
      if (!password || String(password).length < 6) throw new ApiError('Password minimal 6 karakter.');

      const uname = username.toLowerCase();
      const existing = await db.prepare('SELECT username FROM profiles WHERE username = ?').bind(uname).first();
      if (existing) throw new ApiError('Username sudah dipakai. Pilih username lain.');

      const id = crypto.randomUUID();
      const password_hash = await hashPassword(password);

      await db.prepare(
        `INSERT INTO profiles (id, nama, username, password_hash, kelas, no_absen, role)
         VALUES (?, ?, ?, ?, ?, ?, 'siswa')`
      ).bind(id, String(nama).trim(), uname, password_hash, String(kelas).trim(), String(no_absen).trim()).run();

      const token = await createSession(db, id);
      return json({ ok: true, user: { id, nama, username: uname, kelas, no_absen, role: 'siswa' } }, 201, {
        'Set-Cookie': sessionCookie(token, SESSION_DAYS * 86400),
      });
    },

    async login(request) {
      const body = await readJson(request);
      const { username, password } = body;
      if (!username || !password) throw new ApiError('Username dan password wajib diisi.');

      const user = await db.prepare('SELECT * FROM profiles WHERE username = ?')
        .bind(String(username).toLowerCase()).first();
      if (!user || !(await verifyPassword(password, user.password_hash))) {
        throw new ApiError('Username atau password salah.', 401);
      }

      const token = await createSession(db, user.id);
      return json({
        ok: true,
        user: { id: user.id, nama: user.nama, username: user.username, kelas: user.kelas, no_absen: user.no_absen, role: user.role },
      }, 200, { 'Set-Cookie': sessionCookie(token, SESSION_DAYS * 86400) });
    },

    async logout(request) {
      const cookies = parseCookies(request);
      const token = cookies[COOKIE_NAME];
      if (token) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
    },

    async me(request) {
      const user = await requireUser(request, db);

      if (user.role === 'guru') {
        return json({ ok: true, user });
      }

      // Statistik siswa untuk beranda
      const buku = await db.prepare('SELECT COUNT(*) n FROM buku WHERE user_id = ?').bind(user.id).first();
      const rangkuman = await db.prepare('SELECT COUNT(*) n FROM rangkuman WHERE user_id = ?').bind(user.id).first();
      const tesTerakhir = await db.prepare(
        'SELECT kpm, pemahaman, kem, valid, created_at FROM tes_kecepatan WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
      ).bind(user.id).first();

      return json({
        ok: true,
        user,
        stats: {
          jumlah_buku: buku.n,
          jumlah_rangkuman: rangkuman.n,
          tes_terakhir: tesTerakhir || null,
        },
      });
    },

    /* ---------- BUKU (milik siswa sendiri) ---------- */

    async listBuku(request) {
      const user = await requireUser(request, db);
      const rows = await db.prepare(
        'SELECT * FROM buku WHERE user_id = ? ORDER BY created_at DESC'
      ).bind(user.id).all();
      return json({ ok: true, buku: rows.results });
    },

    async createBuku(request) {
      const user = await requireUser(request, db);
      const data = validateBuku(await readJson(request));
      const id = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO buku (id, user_id, judul, pengarang, penerbit, kota_terbit, tahun_terbit)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, user.id, data.judul, data.pengarang, data.penerbit, data.kota_terbit, data.tahun_terbit).run();
      const row = await db.prepare('SELECT * FROM buku WHERE id = ?').bind(id).first();
      return json({ ok: true, buku: row }, 201);
    },

    async updateBuku(request, id) {
      const user = await requireUser(request, db);
      const owned = await db.prepare('SELECT id FROM buku WHERE id = ? AND user_id = ?').bind(id, user.id).first();
      if (!owned) throw new ApiError('Buku tidak ditemukan.', 404);
      const data = validateBuku(await readJson(request));
      await db.prepare(
        `UPDATE buku SET judul=?, pengarang=?, penerbit=?, kota_terbit=?, tahun_terbit=? WHERE id=?`
      ).bind(data.judul, data.pengarang, data.penerbit, data.kota_terbit, data.tahun_terbit, id).run();
      const row = await db.prepare('SELECT * FROM buku WHERE id = ?').bind(id).first();
      return json({ ok: true, buku: row });
    },

    async deleteBuku(request, id) {
      const user = await requireUser(request, db);
      const owned = await db.prepare('SELECT id FROM buku WHERE id = ? AND user_id = ?').bind(id, user.id).first();
      if (!owned) throw new ApiError('Buku tidak ditemukan.', 404);

      const adaRangkuman = await db.prepare('SELECT COUNT(*) n FROM rangkuman WHERE buku_id = ?').bind(id).first();
      if (adaRangkuman.n > 0) throw new ApiError('Buku tidak bisa dihapus karena sudah ada rangkuman.');

      await db.prepare('DELETE FROM buku WHERE id = ?').bind(id).run();
      return json({ ok: true });
    },

    /* ---------- RANGKUMAN (milik siswa) ---------- */

    async listRangkuman(request) {
      const user = await requireUser(request, db);
      const rows = await db.prepare(
        `SELECT r.*, b.judul as judul_buku, b.pengarang, b.penerbit, b.kota_terbit, b.tahun_terbit
         FROM rangkuman r JOIN buku b ON b.id = r.buku_id
         WHERE r.user_id = ? ORDER BY r.created_at DESC`
      ).bind(user.id).all();
      return json({ ok: true, rangkuman: rows.results });
    },

    async createRangkuman(request) {
      const user = await requireUser(request, db);
      const data = validateRangkuman(await readJson(request));

      // Pastikan buku milik siswa ini
      const buku = await db.prepare('SELECT id, judul FROM buku WHERE id = ? AND user_id = ?')
        .bind(data.buku_id, user.id).first();
      if (!buku) throw new ApiError('Buku tidak ditemukan.', 404);

      const id = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO rangkuman (id, user_id, buku_id, halaman_dari, halaman_ke, tanggal, isi)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, user.id, data.buku_id, data.halaman_dari, data.halaman_ke, data.tanggal, data.isi).run();
      const row = await db.prepare('SELECT * FROM rangkuman WHERE id = ?').bind(id).first();
      return json({ ok: true, rangkuman: row }, 201);
    },

    async updateRangkuman(request, id) {
      const user = await requireUser(request, db);
      const owned = await db.prepare('SELECT * FROM rangkuman WHERE id = ? AND user_id = ?').bind(id, user.id).first();
      if (!owned) throw new ApiError('Rangkuman tidak ditemukan.', 404);
      if (owned.nilai !== null) throw new ApiError('Rangkuman sudah dinilai, tidak bisa diedit.');

      const data = validateRangkuman(await readJson(request));
      const buku = await db.prepare('SELECT id FROM buku WHERE id = ? AND user_id = ?')
        .bind(data.buku_id, user.id).first();
      if (!buku) throw new ApiError('Buku tidak ditemukan.', 404);

      await db.prepare(
        `UPDATE rangkuman SET buku_id=?, halaman_dari=?, halaman_ke=?, tanggal=?, isi=? WHERE id=?`
      ).bind(data.buku_id, data.halaman_dari, data.halaman_ke, data.tanggal, data.isi, id).run();
      const row = await db.prepare('SELECT * FROM rangkuman WHERE id = ?').bind(id).first();
      return json({ ok: true, rangkuman: row });
    },

    async deleteRangkuman(request, id) {
      const user = await requireUser(request, db);
      const owned = await db.prepare('SELECT * FROM rangkuman WHERE id = ? AND user_id = ?').bind(id, user.id).first();
      if (!owned) throw new ApiError('Rangkuman tidak ditemukan.', 404);
      if (owned.nilai !== null) throw new ApiError('Rangkuman sudah dinilai, tidak bisa dihapus.');
      await db.prepare('DELETE FROM rangkuman WHERE id = ?').bind(id).run();
      return json({ ok: true });
    },

    /* ---------- TES KECEPATAN MEMBACA ---------- */

    async listTes(request) {
      const user = await requireUser(request, db);
      const rows = await db.prepare(
        'SELECT * FROM tes_kecepatan WHERE user_id = ? ORDER BY created_at DESC'
      ).bind(user.id).all();
      return json({ ok: true, tes: rows.results });
    },

    async createTes(request) {
      const user = await requireUser(request, db);
      const data = validateTes(await readJson(request));
      const id = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO tes_kecepatan (id, user_id, kata, detik, kpm, benar, pemahaman, kem, valid)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, user.id, data.kata, data.detik, data.kpm, data.benar, data.pemahaman, data.kem, data.valid).run();
      const row = await db.prepare('SELECT * FROM tes_kecepatan WHERE id = ?').bind(id).first();
      return json({ ok: true, tes: row }, 201);
    },

    /* ---------- GURU: DASHBOARD ---------- */

    async guruDashboard(request) {
      await requireGuru(request, db);
      const url = new URL(request.url);
      const kelas = url.searchParams.get('kelas') || '';
      const params = kelas ? [kelas] : [];

      const whereKelas = kelas ? 'WHERE p.kelas = ?' : '';
      const siswa = await db.prepare(
        `SELECT COUNT(*) n FROM profiles p WHERE p.role='siswa' ${whereKelas}`
      ).bind(...params).first();

      const aktif = kelas
        ? await db.prepare(
            `SELECT COUNT(DISTINCT r.user_id) n FROM rangkuman r JOIN profiles p ON p.id=r.user_id WHERE p.kelas=?`
          ).bind(kelas).first()
        : await db.prepare(`SELECT COUNT(DISTINCT user_id) n FROM rangkuman`).first();

      const belumDinilai = await db.prepare(
        `SELECT COUNT(*) n FROM rangkuman r ${kelas ? 'JOIN profiles p ON p.id=r.user_id WHERE p.kelas = ? AND' : 'WHERE'} r.nilai IS NULL`
      ).bind(...params).first();

      const rerataKpm = kelas
        ? await db.prepare(
            `SELECT AVG(t.kpm) avg FROM tes_kecepatan t JOIN profiles p ON p.id=t.user_id
             WHERE p.kelas=? AND t.valid=1`
          ).bind(kelas).first()
        : await db.prepare(`SELECT AVG(kpm) avg FROM tes_kecepatan WHERE valid=1`).first();

      return json({
        ok: true,
        dashboard: {
          jumlah_siswa: siswa.n,
          siswa_aktif: aktif.n,
          rangkuman_belum_dinilai: belumDinilai.n,
          rerata_kpm_kelas: rerataKpm.avg ? Math.round(rerataKpm.avg * 10) / 10 : null,
        },
      });
    },

    /* ---------- GURU: DAFTAR SISWA ---------- */

    async guruListSiswa(request) {
      await requireGuru(request, db);
      const url = new URL(request.url);
      const kelas = url.searchParams.get('kelas') || '';
      const sort = url.searchParams.get('sort') || 'no_absen'; // nama | no_absen

      const where = kelas ? 'WHERE role=\'siswa\' AND kelas = ?' : 'WHERE role=\'siswa\'';
      const orderBy = sort === 'nama' ? 'p.nama ASC' : 'CAST(p.no_absen AS INTEGER) ASC, p.no_absen ASC';

      const rows = await db.prepare(
        `SELECT p.id, p.nama, p.kelas, p.no_absen,
           (SELECT COUNT(*) FROM rangkuman r WHERE r.user_id = p.id) jumlah_rangkuman,
           (SELECT AVG(r.nilai) FROM rangkuman r WHERE r.user_id = p.id AND r.nilai IS NOT NULL) rata_nilai,
           (SELECT t.kpm FROM tes_kecepatan t WHERE t.user_id = p.id AND t.valid=1 ORDER BY t.created_at DESC LIMIT 1) kpm_terakhir
         FROM profiles p ${where} ORDER BY ${orderBy}`
      ).bind(...(kelas ? [kelas] : [])).all();

      return json({ ok: true, siswa: rows.results });
    },

    /* ---------- GURU: DETAIL SISWA + PENILAIAN ---------- */

    async guruDetailSiswa(request, id) {
      await requireGuru(request, db);
      const siswa = await db.prepare(
        'SELECT id, nama, username, kelas, no_absen FROM profiles WHERE id = ? AND role = \'siswa\''
      ).bind(id).first();
      if (!siswa) throw new ApiError('Siswa tidak ditemukan.', 404);

      const rangkuman = await db.prepare(
        `SELECT r.*, b.judul as judul_buku, b.pengarang, b.penerbit, b.kota_terbit, b.tahun_terbit
         FROM rangkuman r JOIN buku b ON b.id = r.buku_id
         WHERE r.user_id = ? ORDER BY r.created_at DESC`
      ).bind(id).all();

      return json({ ok: true, siswa, rangkuman: rangkuman.results });
    },

    async guruHapusSiswa(request, id) {
      await requireGuru(request, db);
      const siswa = await db.prepare(
        'SELECT id, nama, kelas FROM profiles WHERE id = ? AND role = \'siswa\''
      ).bind(id).first();
      if (!siswa) throw new ApiError('Siswa tidak ditemukan.', 404);

      // ON DELETE CASCADE otomatis menghapus buku, rangkuman, tes, dan sesi milik siswa
      await db.prepare('DELETE FROM profiles WHERE id = ? AND role = \'siswa\'').bind(id).run();

      return json({ ok: true, message: `Akun ${siswa.nama} berhasil dihapus.` });
    },

    async guruNilai(request, id) {
      await requireGuru(request, db);
      const body = await readJson(request);
      const nilai = Number(body.nilai);
      if (!Number.isInteger(nilai) || nilai < 0 || nilai > 100) {
        throw new ApiError('Nilai harus angka 0 sampai 100.');
      }
      const catatan = String(body.catatan || '').trim().slice(0, 500);

      const rangkuman = await db.prepare('SELECT * FROM rangkuman WHERE id = ?').bind(id).first();
      if (!rangkuman) throw new ApiError('Rangkuman tidak ditemukan.', 404);

      const guru = await requireGuru(request, db);
      await db.prepare(
        `UPDATE rangkuman SET nilai=?, catatan_guru=?, dinilai_oleh=?, dinilai_at=datetime('now') WHERE id=?`
      ).bind(nilai, catatan, guru.id, id).run();

      const row = await db.prepare('SELECT * FROM rangkuman WHERE id = ?').bind(id).first();
      return json({ ok: true, rangkuman: row });
    },

    /* ---------- GURU: REKAP TES ---------- */

    async guruRekapTes(request) {
      await requireGuru(request, db);
      const url = new URL(request.url);
      const kelas = url.searchParams.get('kelas') || '';

      const whereKelas = kelas ? 'WHERE p.kelas = ?' : '';
      const rows = await db.prepare(
        `SELECT p.nama, p.kelas, t.kpm, t.pemahaman, t.kem, t.valid, t.created_at, t.detik
         FROM tes_kecepatan t JOIN profiles p ON p.id = t.user_id ${whereKelas} ORDER BY t.created_at DESC`
      ).bind(...(kelas ? [kelas] : [])).all();

      const rerata = kelas
        ? await db.prepare(
            `SELECT AVG(t.kpm) kpm, AVG(t.pemahaman) pem FROM tes_kecepatan t
             JOIN profiles p ON p.id=t.user_id WHERE p.kelas=? AND t.valid=1`
          ).bind(kelas).first()
        : await db.prepare(
            `SELECT AVG(kpm) kpm, AVG(pemahaman) pem FROM tes_kecepatan WHERE valid=1`
          ).first();

      return json({
        ok: true,
        tes: rows.results,
        rerata: rerata.kpm ? { kpm: Math.round(rerata.kpm * 10) / 10, pemahaman: Math.round(rerata.pem * 10) / 10 } : null,
      });
    },

    /* ---------- GURU: EKSPOR CSV ---------- */

    async guruExportRangkuman(request) {
      await requireGuru(request, db);
      const url = new URL(request.url);
      const kelas = url.searchParams.get('kelas') || '';
      const whereKelas = kelas ? 'WHERE p.kelas = ?' : '';
      const rows = await db.prepare(
        `SELECT p.nama, p.kelas, p.no_absen, r.tanggal, b.judul, b.pengarang, b.penerbit, b.kota_terbit, b.tahun_terbit,
           r.halaman_dari, r.halaman_ke, r.isi, r.nilai, r.catatan_guru, r.created_at
         FROM rangkuman r JOIN buku b ON b.id=r.buku_id JOIN profiles p ON p.id = r.user_id ${whereKelas}
         ORDER BY r.created_at DESC`
      ).bind(...(kelas ? [kelas] : [])).all();

      const header = [
        'Nama', 'Kelas', 'No Absen', 'Tanggal', 'Judul Buku', 'Pengarang', 'Penerbit',
        'Kota Terbit', 'Tahun Terbit', 'Halaman Dari', 'Halaman Ke', 'Isi Rangkuman',
        'Nilai', 'Catatan Guru', 'Waktu Input',
      ];
      const lines = rows.results.map((r) => [
        r.nama, r.kelas, r.no_absen, r.tanggal, r.judul, r.pengarang, r.penerbit,
        r.kota_terbit, r.tahun_terbit, r.halaman_dari, r.halaman_ke, r.isi,
        r.nilai === null ? '' : r.nilai, r.catatan_guru || '', r.created_at,
      ]);
      return csvResponse(header, lines, 'rekap-rangkuman-gelis.csv');
    },

    async guruExportTes(request) {
      await requireGuru(request, db);
      const url = new URL(request.url);
      const kelas = url.searchParams.get('kelas') || '';
      const whereKelas = kelas ? 'WHERE p.kelas = ?' : '';
      const rows = await db.prepare(
        `SELECT p.nama, p.kelas, p.no_absen, t.kata, t.detik, t.kpm, t.benar, t.pemahaman, t.kem, t.valid, t.created_at
         FROM tes_kecepatan t JOIN profiles p ON p.id = t.user_id ${whereKelas} ORDER BY t.created_at DESC`
      ).bind(...(kelas ? [kelas] : [])).all();

      const header = ['Nama', 'Kelas', 'No Absen', 'Jumlah Kata', 'Detik', 'KPM', 'Jawaban Benar', 'Pemahaman (%)', 'KEM', 'Valid', 'Waktu'];
      const lines = rows.results.map((r) => [
        r.nama, r.kelas, r.no_absen, r.kata, r.detik, r.kpm, r.benar, r.pemahaman, r.kem,
        r.valid === 1 ? 'Ya' : 'Tidak', r.created_at,
      ]);
      return csvResponse(header, lines, 'rekap-tes-kecepatan-gelis.csv');
    },
  };
}

async function createSession(db, userId) {
  const token = crypto.randomUUID();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString();
  await db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, userId, expires).run();
  return token;
}

function csvResponse(header, lines, filename) {
  const esc = (v) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return /[;"\n]/.test(s) ? `"${s}"` : s;
  };
  const csv = '\uFEFF' + [header, ...lines].map((row) => row.map(esc).join(';')).join('\r\n');
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}