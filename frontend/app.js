/* ============================================================
   GELIS Digital — Frontend logic (SPA, hash routing)
   SMP Negeri 1 Banjarnegara
   ============================================================ */

/* ---------- KONSTANTA ---------- */
const API_BASE = 'https://gelis-worker.hamkavanderwijck.workers.dev';
const KATA_TARGET = 282;

/* ============================================================
   TEKS BACAAN TES KECEPATAN MEMBACA (JANGAN DIUBAH)
   ============================================================ */
const TEKS_BACAAN = `Pagi itu, Rani datang paling awal ke sekolah. Lorong kelas masih sepi, hanya terdengar suara sapu Pak Darto yang sedang membersihkan halaman. Rani meletakkan tasnya, lalu duduk di bangku dekat jendela.

Ia merogoh laci mejanya untuk mengambil buku bacaan. Tangannya menyentuh sesuatu yang bukan miliknya, yaitu sebuah buku tipis bersampul biru yang sudah lusuh. Di halaman pertama tertulis nama "Dimas" dengan tinta hitam yang mulai pudar.

Rani teringat bahwa tahun lalu meja ini dipakai oleh kakak kelas. Ia membuka halaman berikutnya. Isinya ternyata catatan harian tentang kegiatan membaca pagi. Setiap hari Dimas menulis satu kalimat tentang buku yang ia baca. Pada hari pertama ia menulis, "Hari ini aku baru bisa membaca dua halaman." Seminggu kemudian tulisannya berubah, "Hari ini aku membaca sepuluh halaman dan tidak ingin berhenti."

Rani tersenyum membaca catatan itu. Ia sadar bahwa membaca tidak langsung menjadi cepat. Dimas pun mulai dari sedikit, lalu pelan-pelan terbiasa. Di halaman terakhir, Dimas menulis pesan pendek, "Untuk siapa pun yang duduk di sini, jangan menyerah. Satu halaman setiap hari lebih baik daripada tidak sama sekali."

Rani mengambil pensil dari kotak pensilnya. Di bawah pesan itu ia menulis, "Terima kasih, Kak Dimas. Aku akan mulai hari ini."

Bel masuk berbunyi dan teman-teman mulai berdatangan. Rani menutup buku biru itu dan menyimpannya kembali ke dalam laci. Lalu ia mengeluarkan bukunya sendiri, membuka halaman pertama, dan mulai membaca.

Saat istirahat, Rani menceritakan penemuannya kepada Sinta, sahabatnya. Sinta tertarik dan meminta Rani membawa buku biru itu besok. Mereka sepakat membaca bersama setiap pagi sebelum pelajaran dimulai. Rani juga memutuskan menulis catatan harian seperti Dimas, supaya kelak adik kelas yang duduk di bangkunya bisa ikut belajar dari kebiasaannya. Pagi itu, untuk pertama kalinya, lima menit terasa begitu singkat.`;

/* Verifikasi jumlah kata — tampilkan error jika bukan 282 */
const KATA_AKTUAL = TEKS_BACAAN.split(/\s+/).filter(Boolean).length;
console.info(`[GELIS] Total kata teks bacaan: ${KATA_AKTUAL} (target ${KATA_TARGET})`);
if (KATA_AKTUAL !== KATA_TARGET) {
  document.title = `[PERINGATAN: kata=${KATA_AKTUAL}] GELIS Digital`;
}

/* Baris baca: 5 kata per baris */
function buatBarisBaca() {
  const kata = TEKS_BACAAN.split(/\s+/).filter(Boolean);
  const baris = [];
  for (let i = 0; i < kata.length; i += 5) {
    baris.push(kata.slice(i, i + 5).join(' '));
  }
  return baris;
}

/* Soal pilihan ganda (urutan tetap) */
const SOAL = [
  {
    q: 'Apa yang Rani temukan di laci mejanya?',
    pilihan: [
      'Surat dari Sinta',
      'Buku catatan harian bersampul biru milik Dimas',
      'Buku pelajaran baru',
      'Pensil warna',
    ],
    benar: 1, // indeks jawaban benar
  },
  {
    q: 'Apa isi pesan Dimas di halaman terakhir?',
    pilihan: [
      'Segera kembalikan buku ini',
      'Membaca itu membosankan',
      'Jangan menyerah, satu halaman setiap hari lebih baik daripada tidak sama sekali',
      'Simpan buku ini di perpustakaan',
    ],
    benar: 2,
  },
  {
    q: 'Apa yang Rani putuskan di akhir cerita?',
    pilihan: [
      'Pindah ke bangku lain',
      'Menyerahkan buku itu kepada Pak Darto',
      'Berhenti membaca di pagi hari',
      'Menulis catatan harian seperti Dimas dan membaca bersama Sinta setiap pagi',
    ],
    benar: 3,
  },
];

/* ---------- STATE ---------- */
let currentUser = null;
let sesiCache = null; // {tesId, mulaiMs, baris, barisTerakhirTerlihat}

/* ---------- API HELPER ---------- */
async function api(path, options = {}) {
  const res = await fetch(API_BASE + path, {
    credentials: 'include',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let data = null;
  try { data = await res.json(); } catch { /* kosong */ }
  if (!res.ok) {
    throw new Error((data && data.error) || 'Terjadi kesalahan. Coba lagi.');
  }
  return data;
}

/* ---------- UTIL ---------- */
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function toast(msg, type = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast ' + type;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 3200);
}

function showModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modalBackdrop').hidden = false;
}
function closeModal() { $('#modalBackdrop').hidden = true; }

function konfirmasi(pesan, onYa, labelYa = 'Ya, lanjut', labelTidak = 'Batal') {
  showModal(`
    <p style="font-size:15px;margin-bottom:20px">${esc(pesan)}</p>
    <div class="btn-row">
      <button class="btn btn-ghost" id="mNo">${esc(labelTidak)}</button>
      <button class="btn btn-primary" id="mYa">${esc(labelYa)}</button>
    </div>
  `);
  $('#mNo').onclick = closeModal;
  $('#mYa').onclick = () => { closeModal(); onYa(); };
}

function formatTanggal(t) {
  if (!t) return '-';
  try {
    return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch { return t; }
}
function formatJam(t) {
  if (!t) return '-';
  try {
    return new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return t; }
}

function kategoriKPM(kpm) {
  if (kpm < 200) return { label: 'Di bawah patokan', cls: 'badge-kuning' };
  if (kpm <= 250) return { label: 'Sesuai patokan', cls: 'badge-hijau' };
  return { label: 'Di atas patokan', cls: 'badge-teal' };
}

/* ---------- AUTH UI ---------- */
function updateTampilanAuth() {
  const logoutBtn = $('#logoutBtn');
  const bottomNav = $('#bottomNav');
  if (currentUser) {
    logoutBtn.style.display = 'flex';
    if (currentUser.role === 'siswa') {
      bottomNav.style.display = 'flex';
      $('#app').classList.remove('no-nav');
    } else {
      bottomNav.style.display = 'none';
      $('#app').classList.remove('no-nav');
    }
  } else {
    logoutBtn.style.display = 'none';
    bottomNav.style.display = 'none';
    $('#app').classList.add('no-nav');
  }
}

$('#logoutBtn').onclick = async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
  currentUser = null;
  updateTampilanAuth();
  location.hash = '#/login';
};

/* ---------- ROUTER ---------- */
const routeDefs = {};

function onRoute() {
  let hash = location.hash || '#/login';
  if (hash === '#/') hash = '#/login';
  const path = hash.replace(/^#/, '');

  // Route guru detail siswa: #/guru/siswa/:id
  const mDetail = path.match(/^\/guru\/siswa\/([\w-]+)$/);
  if (mDetail) { return renderGuruDetailSiswa(mDetail[1]); }

  const handler = routeDefs[path] || (() => render404());
  handler();
}

window.addEventListener('hashchange', onRoute);

/* ---------- VIEW: LOGIN ---------- */
routeDefs['/login'] = () => {
  $('#app').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-brand">
        <img src="/logo-sekolah.png" alt="Logo" class="logo" />
        <h1>GELIS Digital</h1>
        <p>Gerakan Literasi Sekolah<br>SMP Negeri 1 Banjarnegara</p>
      </div>
      <div class="card">
        <div class="card-title">Masuk</div>
        <div class="card-sub">Silakan masuk menggunakan username dan password.</div>
        <form id="formLogin">
          <label class="field-label">Username</label>
          <input name="username" autocomplete="username" required />
          <label class="field-label">Password</label>
          <input name="password" type="password" autocomplete="current-password" required />
          <div class="mt-16">
            <button type="submit" class="btn btn-primary" id="btnLogin">Masuk</button>
          </div>
        </form>
        <div class="auth-switch">Belum punya akun? <a href="#/daftar">Daftar sebagai siswa</a></div>
      </div>
    </div>
  `;
  $('#formLogin').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#btnLogin');
    btn.disabled = true; btn.textContent = 'Memproses...';
    try {
      const fd = new FormData(e.target);
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }),
      });
      currentUser = data.user;
      updateTampilanAuth();
      location.hash = currentUser.role === 'guru' ? '#/guru' : '#/beranda';
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Masuk';
    }
  };
};

/* ---------- VIEW: DAFTAR (siswa) ---------- */
routeDefs['/daftar'] = () => {
  $('#app').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-brand">
        <img src="/logo-sekolah.png" alt="Logo" class="logo" />
        <h1>GELIS Digital</h1>
        <p>Pendaftaran Siswa</p>
      </div>
      <div class="card">
        <div class="card-title">Daftar Akun Siswa</div>
        <div class="card-sub">Data digunakan untuk penelitian asli. Isi dengan benar.</div>
        <form id="formDaftar">
          <label class="field-label">Nama Lengkap <span class="req">*</span></label>
          <input name="nama" required placeholder="Contoh: Budi Santoso" />
          <label class="field-label">Kelas <span class="req">*</span></label>
          <input name="kelas" required placeholder="Contoh: VIII A" />
          <label class="field-label">Nomor Absen <span class="req">*</span></label>
          <input name="no_absen" required placeholder="Contoh: 01" />
          <label class="field-label">Username <span class="req">*</span></label>
          <input name="username" required placeholder="3-20 karakter (huruf/angka)" />
          <label class="field-label">Password <span class="req">*</span></label>
          <input name="password" type="password" required minlength="6" placeholder="Minimal 6 karakter" />
          <div class="mt-16">
            <button type="submit" class="btn btn-primary" id="btnDaftar">Daftar</button>
          </div>
        </form>
        <div class="auth-switch">Sudah punya akun? <a href="#/login">Masuk</a></div>
      </div>
    </div>
  `;
  $('#formDaftar').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#btnDaftar');
    btn.disabled = true; btn.textContent = 'Mendaftar...';
    try {
      const fd = new FormData(e.target);
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          nama: fd.get('nama'), kelas: fd.get('kelas'), no_absen: fd.get('no_absen'),
          username: fd.get('username'), password: fd.get('password'),
        }),
      });
      currentUser = data.user;
      updateTampilanAuth();
      toast('Pendaftaran berhasil! Selamat datang, ' + data.user.nama + '!', 'success');
      location.hash = '#/beranda';
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Daftar';
    }
  };
};

/* ---------- VIEW: BERANDA (siswa) ---------- */
routeDefs['/beranda'] = async () => {
  tidakLoginRedirect();
  $('#app').innerHTML = `<div class="card"><div class="card-sub">Memuat...</div></div>`;
  try {
    const data = await api('/api/me');
    const u = data.user;
    const s = data.stats;
    const tesTerakhir = s.tes_terakhir
      ? `KPM ${s.tes_terakhir.kpm} &bullet; Pemahaman ${s.tes_terakhir.pemahaman}%`
      : 'Belum pernah tes';

    $('#app').innerHTML = `
      <div class="page-head">
        <h1>Halo, ${esc(u.nama)}!</h1>
        <p>Kelas ${esc(u.kelas)} &bullet; Absen ${esc(u.no_absen)}</p>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-value">${s.jumlah_buku}</div><div class="stat-label">Buku</div></div>
        <div class="stat-card"><div class="stat-value">${s.jumlah_rangkuman}</div><div class="stat-label">Rangkuman</div></div>
        <div class="stat-card"><div class="stat-value">${s.tes_terakhir ? s.tes_terakhir.kpm : '-'}</div><div class="stat-label">KPM terakhir</div></div>
        <div class="stat-card"><div class="stat-value">${s.tes_terakhir ? s.tes_terakhir.pemahaman + '%' : '-'}</div><div class="stat-label">Pemahaman</div></div>
      </div>

      <div class="mt-16">
        <div class="card">
          <div class="card-title">Tulis Rangkuman</div>
          <div class="card-sub">Catat ringkasan buku yang sudah kamu baca.</div>
          <a href="#/rangkum" class="btn btn-primary">Isi Rangkuman</a>
        </div>
        <div class="card">
          <div class="card-title">Tes Kecepatan Membaca</div>
          <div class="card-sub">Ukur kecepatan dan pemahaman membacamu. (${tesTerakhir})</div>
          <a href="#/tes" class="btn btn-secondary">Mulai Tes</a>
        </div>
      </div>
    `;
  } catch (err) {
    if (err.message.includes('Sesi')) { currentUser = null; updateTampilanAuth(); location.hash = '#/login'; return; }
    $('#app').innerHTML = `<div class="card"><div class="card-sub">${esc(err.message)}</div></div>`;
  }
};

/* ---------- VIEW: BUKU SAYA ---------- */
let bukuEditId = null;

routeDefs['/buku'] = async () => {
  tidakLoginRedirect();
  $('#app').innerHTML = `<div class="card"><div class="card-sub">Memuat...</div></div>`;
  try {
    const data = await api('/api/buku');
    const buku = data.buku;

    const formCard = `
      <div class="card">
        <div class="card-title" id="bukuFormTitle">Tambah Buku</div>
        <div class="card-sub">Isi identitas buku <strong>sekali saja</strong> — dipakai ulang untuk tiap rangkuman.</div>
        <form id="formBuku">
          <input type="hidden" name="id" />
          <label class="field-label">Judul <span class="req">*</span></label>
          <input name="judul" required />
          <label class="field-label">Pengarang <span class="req">*</span></label>
          <input name="pengarang" required />
          <label class="field-label">Penerbit <span class="req">*</span></label>
          <input name="penerbit" required />
          <label class="field-label">Kota Terbit <span class="req">*</span></label>
          <input name="kota_terbit" required />
          <label class="field-label">Tahun Terbit <span class="req">*</span></label>
          <input name="tahun_terbit" type="number" required min="1000" max="9999" placeholder="Contoh: 2020" />
          <div class="btn-row mt-16">
            <button type="submit" class="btn btn-primary" id="btnSimpanBuku">Simpan</button>
            <button type="button" class="btn btn-ghost hidden" id="btnBatalEdit">Batal</button>
          </div>
        </form>
      </div>
    `;

    const listCard = buku.length === 0 ? `
      <div class="card">
        <div class="empty"><div class="big">&#128214;</div>Belum ada buku. Tambahkan buku pertamamu!</div>
      </div>
    ` : `
      <div class="card">
        <div class="card-title">Daftar Buku (${buku.length})</div>
        <div class="list mt-8">
          ${buku.map((b) => `
            <div class="item">
              <div class="item-title">${esc(b.judul)}</div>
              <div class="item-sub">${esc(b.pengarang)} &bullet; ${esc(b.penerbit)}, ${esc(b.kota_terbit)}, ${b.tahun_terbit}</div>
              <div class="item-actions">
                <button class="btn btn-sm btn-secondary" data-edit="${b.id}">Edit</button>
                <button class="btn btn-sm btn-danger" data-hapus="${b.id}">Hapus</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    $('#app').innerHTML = `
      <div class="page-head"><h1>Buku Saya</h1><p>Kelola identitas buku bacaanmu.</p></div>
      ${formCard}
      ${listCard}
    `;

    $('#formBuku').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#btnSimpanBuku');
      btn.disabled = true;
      try {
        const fd = new FormData(e.target);
        const payload = {
          judul: fd.get('judul'), pengarang: fd.get('pengarang'), penerbit: fd.get('penerbit'),
          kota_terbit: fd.get('kota_terbit'), tahun_terbit: fd.get('tahun_terbit'),
        };
        if (bukuEditId) {
          await api('/api/buku/' + bukuEditId, { method: 'PUT', body: JSON.stringify(payload) });
          toast('Buku diperbarui', 'success');
        } else {
          await api('/api/buku', { method: 'POST', body: JSON.stringify(payload) });
          toast('Buku ditambahkan', 'success');
        }
        bukuEditId = null;
        location.hash = '#/buku';
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };

    $('#app').querySelectorAll('[data-edit]').forEach((el) => {
      el.onclick = () => {
        const b = buku.find((x) => x.id === el.dataset.edit);
        if (!b) return;
        bukuEditId = b.id;
        const f = $('#formBuku');
        f.judul.value = b.judul; f.pengarang.value = b.pengarang; f.penerbit.value = b.penerbit;
        f.kota_terbit.value = b.kota_terbit; f.tahun_terbit.value = b.tahun_terbit;
        $('#bukuFormTitle').textContent = 'Edit Buku';
        $('#btnBatalEdit').classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    $('#app').querySelectorAll('[data-hapus]').forEach((el) => {
      el.onclick = () => {
        const b = buku.find((x) => x.id === el.dataset.hapus);
        konfirmasi(`Hapus buku "${b.judul}"?`, async () => {
          try {
            await api('/api/buku/' + b.id, { method: 'DELETE' });
            toast('Buku dihapus', 'success');
            location.hash = '#/buku';
          } catch (err) { toast(err.message, 'error'); }
        }, 'Hapus');
      };
    });

    $('#btnBatalEdit').onclick = () => {
      bukuEditId = null;
      $('#formBuku').reset();
      $('#bukuFormTitle').textContent = 'Tambah Buku';
      $('#btnBatalEdit').classList.add('hidden');
    };
  } catch (err) {
    if (err.message.includes('Sesi')) { currentUser = null; updateTampilanAuth(); location.hash = '#/login'; return; }
    $('#app').innerHTML = `<div class="card"><div class="card-sub">${esc(err.message)}</div></div>`;
  }
};

/* ---------- VIEW: ISI RANGKUMAN ---------- */
routeDefs['/rangkum'] = async () => {
  tidakLoginRedirect();
  $('#app').innerHTML = `<div class="card"><div class="card-sub">Memuat...</div></div>`;
  try {
    const [bukuData, rangkumanData] = await Promise.all([
      api('/api/buku'),
      api('/api/rangkuman'),
    ]);
    const buku = bukuData.buku;

    if (buku.length === 0) {
      $('#app').innerHTML = `
        <div class="page-head"><h1>Isi Rangkuman</h1></div>
        <div class="card">
          <div class="empty"><div class="big">&#128214;</div>
            <p>Kamu belum punya buku. Tambahkan buku dulu sebelum mengisi rangkuman.</p>
            <div class="mt-16"><a href="#/buku" class="btn btn-primary">Tambah Buku</a></div>
          </div>
        </div>
      `;
      return;
    }

    const isiForm = `
      <div class="card">
        <div class="card-title">Tulis Rangkuman Baru</div>
        <form id="formRangkuman">
          <label class="field-label">Pilih Buku <span class="req">*</span></label>
          <select name="buku_id" id="pilihBuku" required>
            <option value="">— Pilih buku —</option>
            ${buku.map((b) => `<option value="${b.id}">${esc(b.judul)}</option>`).join('')}
          </select>

          <div id="bukuIdentitas" class="hidden mt-8">
            <div class="card-sub" style="margin-bottom:0">
              <strong>Identitas buku:</strong><br>
              <span id="idJudul"></span><br>
              <span id="idPengarang"></span><br>
              <span id="idPenerbit"></span>
            </div>
          </div>

          <label class="field-label">Halaman Dari <span class="req">*</span></label>
          <input name="halaman_dari" type="number" required min="1" />
          <label class="field-label">Halaman Sampai <span class="req">*</span></label>
          <input name="halaman_ke" type="number" required min="1" />
          <label class="field-label">Tanggal Membaca <span class="req">*</span></label>
          <input name="tanggal" type="date" required value="${new Date().toISOString().slice(0, 10)}" />
          <label class="field-label">Isi Rangkuman <span class="req">*</span></label>
          <textarea name="isi" id="isiRangkuman" required placeholder="Minimal 30 kata..."></textarea>
          <div class="word-count" id="kataCount">0 / 30 kata</div>

          <div class="btn-row mt-16">
            <button type="submit" class="btn btn-primary" id="btnSimpanRangkuman">Simpan Rangkuman</button>
          </div>
        </form>
      </div>
    `;

    const riwayatBaru = rangkumanData.rangkuman.slice(0, 5);
    const riwayatCard = riwayatBaru.length === 0 ? '' : `
      <div class="card">
        <div class="row-between">
          <div class="card-title" style="margin-bottom:0">Rangkuman Terbaru</div>
          <a href="#/riwayat" class="text-sm" style="color:var(--teal);font-weight:700">Lihat semua</a>
        </div>
        <div class="list mt-8">
          ${riwayatBaru.map(itemRangkumanHtml).join('')}
        </div>
      </div>
    `;

    $('#app').innerHTML = `
      <div class="page-head"><h1>Isi Rangkuman</h1><p>Rangkuman minimal 30 kata.</p></div>
      ${isiForm}
      ${riwayatCard}
    `;

    // Tampilkan identitas buku otomatis
    $('#pilihBuku').onchange = (e) => {
      const b = buku.find((x) => x.id === e.target.value);
      const box = $('#bukuIdentitas');
      if (!b) { box.classList.add('hidden'); return; }
      $('#idJudul').textContent = `Judul: ${b.judul}`;
      $('#idPengarang').textContent = `Pengarang: ${b.pengarang}`;
      $('#idPenerbit').textContent = `Penerbit: ${b.penerbit}, ${b.kota_terbit}, ${b.tahun_terbit}`;
      box.classList.remove('hidden');
    };

    // Penghitung kata
    $('#isiRangkuman').oninput = (e) => {
      const jumlah = e.target.value.trim().split(/\s+/).filter(Boolean).length;
      const el = $('#kataCount');
      el.textContent = `${jumlah} / 30 kata`;
      el.classList.toggle('ok', jumlah >= 30);
    };

    $('#formRangkuman').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#btnSimpanRangkuman');
      const fd = new FormData(e.target);
      const kata = String(fd.get('isi')).trim().split(/\s+/).filter(Boolean).length;
      if (kata < 30) { toast('Rangkuman minimal 30 kata.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      try {
        await api('/api/rangkuman', {
          method: 'POST',
          body: JSON.stringify({
            buku_id: fd.get('buku_id'), halaman_dari: fd.get('halaman_dari'), halaman_ke: fd.get('halaman_ke'),
            tanggal: fd.get('tanggal'), isi: fd.get('isi'),
          }),
        });
        toast('Rangkuman tersimpan!', 'success');
        location.hash = '#/riwayat';
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false; btn.textContent = 'Simpan Rangkuman';
      }
    };
  } catch (err) {
    if (err.message.includes('Sesi')) { currentUser = null; updateTampilanAuth(); location.hash = '#/login'; return; }
    $('#app').innerHTML = `<div class="card"><div class="card-sub">${esc(err.message)}</div></div>`;
  }
};

function itemRangkumanHtml(r) {
  const status = r.nilai === null
    ? '<span class="badge badge-kuning">Belum dinilai</span>'
    : `<span class="badge badge-hijau">Nilai: ${r.nilai}</span>`;
  return `
    <div class="item">
      <div class="item-title">${esc(r.judul_buku)}</div>
      <div class="item-sub">Halaman ${r.halaman_dari}-${r.halaman_ke} &bullet; ${formatTanggal(r.tanggal)}</div>
      <div class="item-meta">${status}</div>
      ${r.catatan_guru ? `<div class="item-sub mt-8"><strong>Catatan guru:</strong> ${esc(r.catatan_guru)}</div>` : ''}
    </div>
  `;
}

/* ---------- VIEW: RIWAYAT RANGKUMAN ---------- */
let rangkumanEditId = null;

routeDefs['/riwayat'] = async () => {
  tidakLoginRedirect();
  $('#app').innerHTML = `<div class="card"><div class="card-sub">Memuat...</div></div>`;
  try {
    const rangkumanData = await api('/api/rangkuman');
    const semua = rangkumanData.rangkuman;

    const body = semua.length === 0
      ? `<div class="card"><div class="empty"><div class="big">&#128221;</div>Belum ada rangkuman.<br>Mulai dengan <a href="#/rangkum" style="color:var(--teal);font-weight:700">mengisi rangkuman</a>!</div></div>`
      : `<div class="list">${semua.map((r) => {
          const dapatEdit = r.nilai === null;
          return `
            <div class="item">
              <div class="item-title">${esc(r.judul_buku)}</div>
              <div class="item-sub">Halaman ${r.halaman_dari}-${r.halaman_ke} &bullet; ${formatTanggal(r.tanggal)}</div>
              <div class="item-meta">
                ${r.nilai === null
                  ? '<span class="badge badge-kuning">Belum dinilai</span>'
                  : `<span class="badge badge-hijau">Nilai: ${r.nilai}</span>`}
              </div>
              <div class="item-sub mt-8" style="line-height:1.5">${esc(r.isi)}</div>
              ${r.catatan_guru ? `<div class="item-sub mt-8"><strong>Catatan guru:</strong> ${esc(r.catatan_guru)}</div>` : ''}
              ${dapatEdit ? `
                <div class="item-actions">
                  <button class="btn btn-sm btn-secondary" data-edit-w="${r.id}">Edit</button>
                  <button class="btn btn-sm btn-danger" data-hapus-w="${r.id}">Hapus</button>
                </div>` : ''}
            </div>
          `;
        }).join('')}</div>`;

    $('#app').innerHTML = `
      <div class="page-head"><h1>Riwayat Rangkuman</h1><p>${semua.length} rangkuman tersimpan.</p></div>
      ${body}
    `;

    $('#app').querySelectorAll('[data-edit-w]').forEach((el) => {
      el.onclick = () => bukaEditRangkuman(semua.find((x) => x.id === el.dataset.editW));
    });
    $('#app').querySelectorAll('[data-hapus-w]').forEach((el) => {
      el.onclick = () => {
        konfirmasi('Hapus rangkuman ini?', async () => {
          try {
            await api('/api/rangkuman/' + el.dataset.hapusW, { method: 'DELETE' });
            toast('Rangkuman dihapus', 'success');
            location.hash = '#/riwayat';
          } catch (err) { toast(err.message, 'error'); }
        }, 'Hapus');
      };
    });
  } catch (err) {
    if (err.message.includes('Sesi')) { currentUser = null; updateTampilanAuth(); location.hash = '#/login'; return; }
    $('#app').innerHTML = `<div class="card"><div class="card-sub">${esc(err.message)}</div></div>`;
  }
};

async function bukaEditRangkuman(r) {
  let buku = [];
  try {
    const d = await api('/api/buku');
    buku = d.buku;
  } catch {}
  showModal(`
    <div class="card-title mb-8">Edit Rangkuman</div>
    <form id="formEditRangkuman">
      <label class="field-label">Buku</label>
      <select name="buku_id" required>
        ${buku.map((b) => `<option value="${b.id}" ${b.id === r.buku_id ? 'selected' : ''}>${esc(b.judul)}</option>`).join('')}
      </select>
      <label class="field-label">Halaman Dari</label>
      <input name="halaman_dari" type="number" required min="1" value="${r.halaman_dari}" />
      <label class="field-label">Halaman Sampai</label>
      <input name="halaman_ke" type="number" required min="1" value="${r.halaman_ke}" />
      <label class="field-label">Tanggal</label>
      <input name="tanggal" type="date" required value="${r.tanggal}" />
      <label class="field-label">Isi Rangkuman (min 30 kata)</label>
      <textarea name="isi" required>${esc(r.isi)}</textarea>
      <div class="btn-row mt-16">
        <button type="submit" class="btn btn-primary">Simpan</button>
        <button type="button" class="btn btn-ghost" id="mBatalEdit">Batal</button>
      </div>
    </form>
  `);
  $('#mBatalEdit').onclick = closeModal;
  $('#formEditRangkuman').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/rangkuman/' + r.id, {
        method: 'PUT',
        body: JSON.stringify({
          buku_id: fd.get('buku_id'), halaman_dari: fd.get('halaman_dari'), halaman_ke: fd.get('halaman_ke'),
          tanggal: fd.get('tanggal'), isi: fd.get('isi'),
        }),
      });
      closeModal();
      toast('Rangkuman diperbarui', 'success');
      location.hash = '#/riwayat';
    } catch (err) { toast(err.message, 'error'); }
  };
}

/* ============================================================
   TES KECEPATAN MEMBACA
   ============================================================ */

routeDefs['/tes'] = () => {
  tidakLoginRedirect();
  renderPetunjukTes();
};

function renderPetunjukTes() {
  $('#app').innerHTML = `
    <div class="page-head"><h1>Tes Kecepatan Membaca</h1></div>
    <div class="card">
      <div class="section-letter">A. Petunjuk</div>
      <ul style="margin-left:18px;font-size:14.5px;display:flex;flex-direction:column;gap:8px">
        <li>Bacalah teks dengan <strong>wajar</strong> — jangan terburu-buru, tapi pahami isinya.</li>
        <li>Teks tampil dalam baris 5 kata. Gulir ke bawah untuk membaca sampai selesai.</li>
        <li>Waktu mulai otomatis saat tombol <strong>Mulai</strong> ditekan dan berhenti saat kamu menekan <strong>Selesai</strong>.</li>
        <li>Tombol Selesai hanya aktif setelah baris terakhir terlihat.</li>
        <li>Setelah selesai, jawab <strong>3 soal pemahaman</strong>. Teks tidak bisa dibuka kembali.</li>
        <li>Jika selesai kurang dari 30 detik, tes dianggap tidak valid dan diulang.</li>
      </ul>
      <div class="mt-24">
        <button class="btn btn-primary" id="btnMulaiTes">Mulai Membaca</button>
      </div>
    </div>
  `;
  $('#btnMulaiTes').onclick = mulaiTes;
}

function mulaiTes() {
  // Verifikasi jumlah kata sebelum mulai
  if (KATA_AKTUAL !== KATA_TARGET) {
    showModal(`
      <div class="card-title mb-8" style="color:var(--merah)">Kesalahan Konfigurasi Teks</div>
      <p>Jumlah kata teks bacaan adalah <strong>${KATA_AKTUAL}</strong>, seharusnya <strong>${KATA_TARGET}</strong>.<br>
      Hubungi pengembang aplikasi.</p>
      <div class="btn-row mt-16"><button class="btn btn-primary" id="mTutup">Tutup</button></div>
    `);
    $('#mTutup').onclick = closeModal;
    return;
  }

  const baris = buatBarisBaca();
  sesiCache = { baris, mulaiMs: null, barisTerakhirTerlihat: false, selesaiAktif: false };

  $('#app').innerHTML = `
    <div class="reading-screen">
      <div class="reading-timer">
        <span>⏱ <span id="timerTes">00:00</span></span>
        <span class="text-sm" style="font-weight:600" id="barisInfo">Baris 1 / ${baris.length}</span>
      </div>
      <div class="reading-viewport" id="viewportBaca">
        ${baris.map((b, i) => `<div class="reading-line" data-baris="${i}">${esc(b)}</div>`).join('')}
      </div>
      <div style="padding:14px 16px;border-top:1px solid var(--card-border)">
        <button class="btn btn-primary" id="btnSelesaiBaca" disabled>Selesai Membaca</button>
      </div>
    </div>
  `;

  const viewport = $('#viewportBaca');
  const timerEl = $('#timerTes');
  const btnSelesai = $('#btnSelesaiBaca');

  // IntersectionObserver: catat baris terjauh yang pernah terlihat
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const idx = Number(entry.target.dataset.baris);
        if (idx === baris.length - 1) {
          sesiCache.barisTerakhirTerlihat = true;
          btnSelesai.disabled = false;
          btnSelesai.textContent = 'Selesai Membaca ✓';
        }
        entry.target.classList.add('done');
      }
    });
  }, { root: viewport, threshold: 0.6 });

  baris.forEach((_, i) => observer.observe(viewport.children[i]));

  // Timer mulai
  sesiCache.mulaiMs = Date.now();
  const timer = setInterval(() => {
    const detik = Math.floor((Date.now() - sesiCache.mulaiMs) / 1000);
    const m = String(Math.floor(detik / 60)).padStart(2, '0');
    const s = String(detik % 60).padStart(2, '0');
    timerEl.textContent = `${m}:${s}`;
  }, 200);

  btnSelesai.onclick = () => {
    clearInterval(timer);
    observer.disconnect();
    const detik = (Date.now() - sesiCache.mulaiMs) / 1000;
    sesiCache.detik = detik;
    renderSoalTes();
  };
}

function renderSoalTes() {
  $('#app').innerHTML = `
    <div class="page-head"><h1>Soal Pemahaman</h1><p>Teks telah disembunyikan. Jawab 3 soal berikut.</p></div>
    <div class="card">
      <div class="row-between mb-8">
        <span class="badge badge-teal">Soal 1 dari 3</span>
      </div>
      <div id="soalWrap"></div>
    </div>
  `;
  sesiCache.jawaban = [];
  tampilkanSoal(0);
}

function tampilkanSoal(idx) {
  if (idx >= SOAL.length) { return hitungHasilTes(); }
  const soal = SOAL[idx];
  const wrap = $('#soalWrap');
  wrap.innerHTML = `
    <div class="section-letter">Soal ${idx + 1}</div>
    <p style="font-weight:700;font-size:16px;margin-bottom:14px">${esc(soal.q)}</p>
    ${soal.pilihan.map((p, i) => `
      <button class="quiz-option" data-p="${i}">
        <span class="quiz-letter">${String.fromCharCode(65 + i)}</span>${esc(p)}
      </button>
    `).join('')}
    ${idx > 0 ? '<button class="btn btn-ghost btn-sm mt-16" id="backSoal">&larr; Kembali</button>' : ''}
  `;

  wrap.querySelectorAll('.quiz-option').forEach((el) => {
    el.onclick = () => {
      wrap.querySelectorAll('.quiz-option').forEach((x) => x.classList.remove('selected'));
      el.classList.add('selected');
      sesiCache.jawaban[idx] = Number(el.dataset.p);
      setTimeout(() => tampilkanSoal(idx + 1), 250);
    };
  });

  const back = $('#backSoal');
  if (back) back.onclick = () => tampilkanSoal(idx - 1);
}

function hitungHasilTes() {
  const benar = SOAL.reduce((acc, s, i) => acc + (sesiCache.jawaban[i] === s.benar ? 1 : 0), 0);
  const detik = sesiCache.detik;
  const kata = KATA_AKTUAL;
  const kpm = Math.round((kata / (detik / 60)) * 10) / 10;
  const pemahaman = Math.round((benar / 3) * 100);
  const kem = Math.round(kpm * (pemahaman / 100) * 10) / 10;
  const valid = detik >= 30;
  const kat = kategoriKPM(kpm);

  // Simpan ke server (backend menghitung kpm, pemahaman, kem dari detik + benar)
  api('/api/tes', {
    method: 'POST',
    body: JSON.stringify({ detik, benar, kata }),
  }).catch((err) => console.warn('Gagal simpan tes:', err.message));

  $('#app').innerHTML = `
    <div class="page-head"><h1>Hasil Tes</h1></div>
    <div class="card">
      <div class="result-box">
        <div class="result-big">${kpm}</div>
        <div class="text-sec text-sm">Kata per Menit (KPM)</div>
        <div class="mt-8">
          <span class="badge ${kat.cls}">${kat.label}</span>
          <span class="badge ${valid ? 'badge-hijau' : 'badge-merah'}">${valid ? 'Valid' : 'Tidak valid (dibawah 30 detik)'}</span>
        </div>
      </div>
      <div class="result-grid">
        <div class="result-cell"><div class="v">${benar}/3</div><div class="l">Jawaban Benar</div></div>
        <div class="result-cell"><div class="v">${pemahaman}%</div><div class="l">Pemahaman</div></div>
        <div class="result-cell"><div class="v">${kem}</div><div class="l">KEM</div></div>
      </div>
      <div class="result-grid">
        <div class="result-cell"><div class="v" style="font-size:15px">${Math.round(detik)} dtk</div><div class="l">Waktu</div></div>
        <div class="result-cell"><div class="v" style="font-size:15px">${pemahaman >= 70 ? 'Baik' : 'Perlu ditingkatkan'}</div><div class="l">Pemahaman</div></div>
      </div>
      ${!valid ? `<div class="mt-16"><div class="card-sub" style="color:var(--merah)">Tes selesai terlalu cepat (&lt;30 detik). Silakan ulangi dengan membaca wajar.</div></div>` : ''}
      <div class="btn-row mt-24">
        <a href="#/tes" class="btn btn-secondary">Ulangi Tes</a>
        <a href="#/riwayat-tes" class="btn btn-primary">Lihat Riwayat Tes</a>
      </div>
    </div>
  `;

  sesiCache = null;
}

/* ---------- VIEW: RIWAYAT TES ---------- */
routeDefs['/riwayat-tes'] = async () => {
  tidakLoginRedirect();
  $('#app').innerHTML = `<div class="card"><div class="card-sub">Memuat...</div></div>`;
  try {
    const data = await api('/api/tes');
    const tes = data.tes;

    const body = tes.length === 0
      ? `<div class="card"><div class="empty"><div class="big">&#9203;</div>Belum ada tes.<br><a href="#/tes" style="color:var(--teal);font-weight:700">Mulai tes sekarang</a></div></div>`
      : `<div class="table-wrap"><table>
          <thead><tr><th>Tanggal</th><th>KPM</th><th>Pemahaman</th><th>KEM</th><th>Status</th></tr></thead>
          <tbody>
            ${tes.map((t) => `
              <tr>
                <td>${formatJam(t.created_at)}</td>
                <td><strong>${t.kpm}</strong></td>
                <td>${t.pemahaman}%</td>
                <td>${t.kem}</td>
                <td><span class="badge ${t.valid === 1 ? 'badge-hijau' : 'badge-merah'}">${t.valid === 1 ? 'Valid' : 'Tidak valid'}</span></td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;

    $('#app').innerHTML = `
      <div class="page-head"><h1>Riwayat Tes</h1><p>${tes.length} percobaan tersimpan.</p></div>
      ${body}
    `;
  } catch (err) {
    if (err.message.includes('Sesi')) { currentUser = null; updateTampilanAuth(); location.hash = '#/login'; return; }
    $('#app').innerHTML = `<div class="card"><div class="card-sub">${esc(err.message)}</div></div>`;
  }
};

/* ============================================================
   VIEW GURU
   ============================================================ */

routeDefs['/guru'] = async () => {
  if (guruRedirect()) return;
  renderGuruDash();
};

async function renderGuruDash() {
  $('#app').innerHTML = `
    <div class="page-head"><h1>Dasbor Rekap</h1><p>Rekap kegiatan GELIS per kelas.</p></div>
    <div class="card">
      <label class="field-label">Filter Kelas</label>
      <div class="filter-row">
        <select id="guruPilihKelas">
          <option value="">Semua kelas</option>
          ${daftarKelasOptions()}
        </select>
        <button class="btn btn-sm btn-secondary" id="guruBtnFilter">Terapkan</button>
      </div>
      <div id="guruStatGrid" style="margin-top:8px"><div class="card-sub">Memuat...</div></div>
    </div>
    <div class="card">
      <div class="card-title">Tautan Cepat</div>
      <div class="list mt-8">
        <a href="#/guru/siswa" class="btn btn-secondary">Daftar Siswa per Kelas</a>
        <a href="#/guru/rekap-tes" class="btn btn-secondary">Rekap Kecepatan Membaca</a>
      </div>
    </div>
  `;
  $('#guruBtnFilter').onclick = () => {
    const kelas = $('#guruPilihKelas').value;
    muatDashboardGuru(kelas);
  };
  muatDashboardGuru('');
}

function daftarKelasOptions() {
  // Kelas dari daftar siswa (diisi setelah muat siswa); fallback umum
  return window.__daftarKelasCache
    ? window.__daftarKelasCache.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('')
    : '';
}

async function muatDashboardGuru(kelas) {
  const grid = $('#guruStatGrid');
  grid.innerHTML = '<div class="card-sub">Memuat...</div>';
  try {
    const q = kelas ? '?kelas=' + encodeURIComponent(kelas) : '';
    const data = await api('/api/guru/dashboard' + q);
    const d = data.dashboard;
    grid.innerHTML = `
      <div class="stats-grid" style="margin-top:10px">
        <div class="stat-card"><div class="stat-value">${d.jumlah_siswa}</div><div class="stat-label">Siswa terdaftar</div></div>
        <div class="stat-card"><div class="stat-value">${d.siswa_aktif}</div><div class="stat-label">Siswa aktif rangkuman</div></div>
        <div class="stat-card"><div class="stat-value">${d.rangkuman_belum_dinilai}</div><div class="stat-label">Belum dinilai</div></div>
        <div class="stat-card"><div class="stat-value">${d.rerata_kpm_kelas ?? '-'}</div><div class="stat-label">Rata-rata KPM</div></div>
      </div>
    `;
  } catch (err) {
    grid.innerHTML = `<div class="card-sub" style="color:var(--merah)">${esc(err.message)}</div>`;
  }
}

routeDefs['/guru/siswa'] = async () => {
  if (guruRedirect()) return;
  renderGuruListSiswa();
};

async function renderGuruListSiswa() {
  $('#app').innerHTML = `
    <div class="page-head"><h1>Daftar Siswa</h1><p>Rekapitulasi rangkuman per siswa.</p></div>
    <div class="card">
      <label class="field-label">Filter Kelas & Urutkan</label>
      <div class="filter-row">
        <select id="siswaFilterKelas"><option value="">Semua kelas</option></select>
        <select id="siswaSort">
          <option value="no_absen">Urut: No. Absen</option>
          <option value="nama">Urut: Nama</option>
        </select>
        <button class="btn btn-sm btn-primary" id="btnMuatSiswa">Tampilkan</button>
      </div>
    </div>
    <div id="siswaTabelWrap"><div class="card"><div class="card-sub">Memuat...</div></div></div>
  `;
  // Muat daftar kelas dari siswa
  try {
    const d = await api('/api/guru/siswa');
    const kelasSet = [...new Set(d.siswa.map((s) => s.kelas).filter(Boolean))].sort();
    window.__daftarKelasCache = kelasSet;
    const sel = $('#siswaFilterKelas');
    sel.innerHTML = '<option value="">Semua kelas</option>' + kelasSet.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('');
    tampilkanTabelSiswa(d.siswa);
  } catch (err) { toast(err.message, 'error'); }

  $('#btnMuatSiswa').onclick = async () => {
    const kelas = $('#siswaFilterKelas').value;
    const sort = $('#siswaSort').value;
    try {
      const qs = '?sort=' + sort + (kelas ? '&kelas=' + encodeURIComponent(kelas) : '');
      const d = await api('/api/guru/siswa' + qs);
      tampilkanTabelSiswa(d.siswa);
    } catch (err) { toast(err.message, 'error'); }
  };
}

function tampilkanTabelSiswa(siswa) {
  const wrap = $('#siswaTabelWrap');
  if (siswa.length === 0) {
    wrap.innerHTML = `<div class="card"><div class="empty">Tidak ada siswa.</div></div>`;
    return;
  }
  wrap.innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>Nama</th><th>Absen</th><th>Rangkuman</th><th>Rata Nilai</th><th>KPM</th><th>Aksi</th></tr></thead>
      <tbody>
        ${siswa.map((s) => `
          <tr>
            <td><strong>${esc(s.nama)}</strong><br><span class="text-sec text-sm">${esc(s.kelas)}</span></td>
            <td>${esc(s.no_absen)}</td>
            <td>${s.jumlah_rangkuman}</td>
            <td>${s.rata_nilai !== null ? Math.round(s.rata_nilai * 10) / 10 : '-'}</td>
            <td>${s.kpm_terakhir !== null ? s.kpm_terakhir : '-'}</td>
            <td><a href="#/guru/siswa/${s.id}" class="btn btn-sm btn-secondary">Detail</a></td>
          </tr>`).join('')}
      </tbody>
    </table></div>
  `;
}

async function renderGuruDetailSiswa(id) {
  if (guruRedirect()) return;
  $('#app').innerHTML = `<div class="card"><div class="card-sub">Memuat...</div></div>`;
  try {
    const data = await api('/api/guru/siswa/' + id);
    const siswa = data.siswa;
    const rangkuman = data.rangkuman;

    const listRangkuman = rangkuman.length === 0
      ? `<div class="empty">Siswa ini belum punya rangkuman.</div>`
      : `<div class="list">
          ${rangkuman.map((r) => `
            <div class="item">
              <div class="row-between">
                <div class="item-title">${esc(r.judul_buku)}</div>
                ${r.nilai === null ? '<span class="badge badge-kuning">Belum dinilai</span>' : `<span class="badge badge-hijau">Nilai: ${r.nilai}</span>`}
              </div>
              <div class="item-sub">Halaman ${r.halaman_dari}-${r.halaman_ke} &bullet; ${formatTanggal(r.tanggal)}</div>
              <div class="item-sub mt-8" style="line-height:1.5">${esc(r.isi)}</div>
              <div class="mt-16">
                <button class="btn btn-sm btn-primary" data-nilai="${r.id}">${r.nilai === null ? 'Beri Nilai' : 'Ubah Nilai'}</button>
              </div>
              <div id="formNilai-${r.id}" class="hidden mt-16" style="border-top:1px dashed var(--card-border);padding-top:14px">
                <label class="field-label">Nilai (0-100)</label>
                <input type="number" min="0" max="100" id="nilaiInput-${r.id}" value="${r.nilai ?? ''}" placeholder="Contoh: 85" />
                <label class="field-label">Catatan</label>
                <textarea id="catatanInput-${r.id}" placeholder="Catatan untuk siswa (opsional)">${esc(r.catatan_guru || '')}</textarea>
                <div class="btn-row mt-8">
                  <button class="btn btn-sm btn-primary" data-simpan-nilai="${r.id}">Simpan Nilai</button>
                  <button class="btn btn-sm btn-ghost" data-batal-nilai="${r.id}">Batal</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>`;

    $('#app').innerHTML = `
      <a href="#/guru/siswa" class="text-sm" style="color:var(--teal);font-weight:700">&larr; Kembali ke daftar</a>
      <div class="page-head">
        <div class="row-between">
          <div>
            <h1>${esc(siswa.nama)}</h1>
            <p>Kelas ${esc(siswa.kelas)} &bullet; Absen ${esc(siswa.no_absen)}</p>
          </div>
          <button class="btn btn-sm btn-danger" id="btnHapusSiswa">&#128465; Hapus Akun</button>
        </div>
      </div>
      ${listRangkuman}
    `;

    // Hapus akun siswa
    $('#btnHapusSiswa').onclick = () => {
      konfirmasi(
        `Yakin ingin menghapus akun "${siswa.nama}"? Semua buku, rangkuman, dan tes miliknya akan ikut terhapus. Tindakan ini tidak bisa dibatalkan.`,
        async () => {
          try {
            const r = await api('/api/guru/siswa/' + id, { method: 'DELETE' });
            toast(r.message || 'Akun dihapus', 'success');
            location.hash = '#/guru/siswa';
          } catch (err) { toast(err.message, 'error'); }
        },
        'Ya, hapus akun'
      );
    };

    // Handler tombol nilai
    $('#app').querySelectorAll('[data-nilai]').forEach((el) => {
      el.onclick = () => {
        const rid = el.dataset.nilai;
        const form = $('#formNilai-' + rid);
        form.classList.toggle('hidden');
      };
    });
    $('#app').querySelectorAll('[data-batal-nilai]').forEach((el) => {
      el.onclick = (e) => {
        const rid = String(e.target.dataset.batalNilai);
        $('#formNilai-' + rid).classList.add('hidden');
      };
    });
    $('#app').querySelectorAll('[data-simpan-nilai]').forEach((el) => {
      el.onclick = async (e) => {
        const rid = String(e.target.dataset.simpanNilai);
        const nilai = $('#nilaiInput-' + rid).value;
        const catatan = $('#catatanInput-' + rid).value;
        try {
          await api('/api/guru/rangkuman/' + rid + '/nilai', {
            method: 'POST',
            body: JSON.stringify({ nilai, catatan }),
          });
          toast('Nilai tersimpan!', 'success');
          renderGuruDetailSiswa(id);
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  } catch (err) {
    if (err.message.includes('Sesi')) { currentUser = null; updateTampilanAuth(); location.hash = '#/login'; return; }
    $('#app').innerHTML = `<div class="card"><div class="card-sub">${esc(err.message)}</div></div>`;
  }
}

routeDefs['/guru/rekap-tes'] = async () => {
  if (guruRedirect()) return;
  renderGuruRekapTes();
};

async function renderGuruRekapTes() {
  $('#app').innerHTML = `
    <div class="page-head"><h1>Rekap Kecepatan Membaca</h1><p>Semua hasil tes kecepatan membaca.</p></div>
    <div class="card">
      <div class="filter-row">
        <select id="rekapKelas"><option value="">Semua kelas</option></select>
        <button class="btn btn-sm btn-secondary" id="rekapFilter">Terapkan</button>
      </div>
      <div id="rekapRerata" style="margin-bottom:12px"></div>
      <button class="btn btn-sm btn-secondary" id="btnExportTes">&#8681; Ekspor CSV</button>
    </div>
    <div id="rekapTabelWrap"><div class="card"><div class="card-sub">Memuat...</div></div></div>
  `;

  try {
    const d = await api('/api/guru/siswa');
    const kelasSet = [...new Set(d.siswa.map((s) => s.kelas).filter(Boolean))].sort();
    window.__daftarKelasCache = kelasSet;
    $('#rekapKelas').innerHTML = '<option value="">Semua kelas</option>' + kelasSet.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('');
  } catch {}

  const muat = async () => {
    const kelas = $('#rekapKelas').value;
    const q = kelas ? '?kelas=' + encodeURIComponent(kelas) : '';
    try {
      const data = await api('/api/guru/rekap-tes' + q);
      $('#rekapRerata').innerHTML = data.rerata
        ? `<span class="badge badge-teal">Rata-rata KPM ${data.rerata.kpm} &bullet; Pemahaman ${data.rerata.pemahaman}%</span>`
        : `<span class="badge badge-abu">Belum ada tes valid</span>`;
      const tes = data.tes;
      $('#rekapTabelWrap').innerHTML = tes.length === 0
        ? `<div class="card"><div class="empty">Belum ada tes.</div></div>`
        : `<div class="table-wrap"><table>
            <thead><tr><th>Nama</th><th>Kelas</th><th>KPM</th><th>Pemahaman</th><th>KEM</th><th>Status</th><th>Waktu</th></tr></thead>
            <tbody>
              ${tes.map((t) => `
                <tr>
                  <td><strong>${esc(t.nama)}</strong></td>
                  <td>${esc(t.kelas)}</td>
                  <td>${t.kpm}</td>
                  <td>${t.pemahaman}%</td>
                  <td>${t.kem}</td>
                  <td><span class="badge ${t.valid === 1 ? 'badge-hijau' : 'badge-merah'}">${t.valid === 1 ? 'Valid' : 'Tidak valid'}</span></td>
                  <td>${formatJam(t.created_at)}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>`;
    } catch (err) { toast(err.message, 'error'); }
  };

  $('#rekapFilter').onclick = muat;
  $('#btnExportTes').onclick = () => {
    const kelas = $('#rekapKelas').value;
    window.open(API_BASE + '/api/guru/export/tes' + (kelas ? '?kelas=' + encodeURIComponent(kelas) : ''), '_blank');
  };
  muat();
}

/* ---------- EKSPOR CSV (rangkuman) dari dasbor guru ---------- */
function tombolExportRangkuman(kelas) {
  window.open(API_BASE + '/api/guru/export/rangkuman' + (kelas ? '?kelas=' + encodeURIComponent(kelas) : ''), '_blank');
}

/* ---------- 404 ---------- */
function render404() {
  $('#app').innerHTML = `
    <div class="card" style="text-align:center;padding:50px 20px">
      <div class="big" style="font-size:56px;font-weight:900;color:var(--teal)">404</div>
      <p class="text-sec mt-16">Halaman tidak ditemukan.</p>
      <div class="mt-24"><a href="#/beranda" class="btn btn-primary">Kembali ke Beranda</a></div>
    </div>
  `;
}

/* ---------- GUARD ---------- */
function tidakLoginRedirect() {
  if (!currentUser) {
    // Coba ambil sesi dari cookie via /api/me
    api('/api/me').then((d) => {
      currentUser = d.user;
      updateTampilanAuth();
      onRoute();
    }).catch(() => {
      location.hash = '#/login';
    });
    return true;
  }
  return false;
}

function guruRedirect() {
  if (!currentUser || currentUser.role !== 'guru') {
    toast('Akses khusus guru.', 'error');
    location.hash = '#/login';
    return true;
  }
  return false;
}

/* ---------- BOTTOM NAV ACTIVE ---------- */
function setNavActive() {
  const nav = location.hash.replace(/^#/, '');
  document.querySelectorAll('.bottom-nav a').forEach((a) => {
    const target = a.dataset.nav;
    let aktif = false;
    if (target === 'beranda' && nav === '/beranda') aktif = true;
    if (target === 'buku' && nav === '/buku') aktif = true;
    if (target === 'rangkum' && nav === '/rangkum') aktif = true;
    if (target === 'tes' && (nav === '/tes' || nav === '/riwayat-tes')) aktif = true;
    if (target === 'riwayat' && nav === '/riwayat') aktif = true;
    a.classList.toggle('active', aktif);
  });
}

/* ---------- INIT ---------- */
(async function init() {
  // Muat sesi awal
  try {
    const d = await api('/api/me');
    currentUser = d.user;
  } catch { currentUser = null; }

  updateTampilanAuth();
  window.addEventListener('hashchange', setNavActive);
  setNavActive();
  onRoute();
})();