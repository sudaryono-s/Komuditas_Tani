import './style.css';
import Chart from 'chart.js/auto';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut,
} from 'firebase/auth';
import { auth, konfigurasiAda } from './firebase.js';
import * as D from './data.js';
import * as HP from './sumberHp.js';

const { katalog, KOM, WIL, LEVEL, NAMA_SUMBER, rupiah } = D;
const $ = (s, el = document) => el.querySelector(s);
const layar = $('#layar');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let pengguna = null; let profil = null; let grafik = [];

function pesan(t, ms = 3000) { const p = $('#pesan'); p.textContent = t; p.hidden = false; clearTimeout(pesan.t); pesan.t = setTimeout(() => { p.hidden = true; }, ms); }
const bolehIsi = () => ['admin', 'entry'].includes(profil?.role);
const panah = (c) => (c == null ? '<span class="tetap">–</span>' : c > 0 ? `<span class="naik">▲ ${c}%</span>` : c < 0 ? `<span class="turun">▼ ${Math.abs(c)}%</span>` : '<span class="tetap">● 0%</span>');
const opsi = (arr, pilih) => arr.map(([v, t]) => `<option value="${esc(v)}" ${v === pilih ? 'selected' : ''}>${esc(t)}</option>`).join('');
const opsiKom = (p) => opsi(katalog.komoditas.map((k) => [k.id, k.nama]), p);
const namaSumber = (s) => NAMA_SUMBER[s] || s;
function hapusGrafik() { grafik.forEach((g) => g.destroy()); grafik = []; }

// ================= LOGIN =================
function layarLogin() {
  $('#menu').hidden = true; $('#tombolKeluar').hidden = true;
  if (!konfigurasiAda) { layar.innerHTML = '<div class="kartu">Konfigurasi Firebase belum diisi. Lihat PANDUAN.md langkah 4.</div>'; return; }
  layar.innerHTML = `
    <div class="kartu">
      <h3>Masuk</h3>
      <label>Email</label><input id="email" type="email" autocomplete="email">
      <label>Kata sandi</label><input id="sandi" type="password" autocomplete="current-password">
      <button class="utama" id="masuk">Masuk</button>
      <div class="grid2" style="margin-top:10px">
        <button class="kedua" id="daftar">Daftar akun baru</button>
        <button class="kedua" id="lupa">Lupa sandi</button>
      </div>
      <p class="ket">Pengguna baru harus diundang Admin terlebih dahulu, lalu mendaftar dengan email yang sama.</p>
    </div>`;
  const ambil = () => [$('#email').value.trim(), $('#sandi').value];
  $('#masuk').onclick = async () => { try { await signInWithEmailAndPassword(auth, ...ambil()); } catch (e) { pesan('Gagal masuk: ' + e.code); } };
  $('#daftar').onclick = async () => {
    try { const r = await createUserWithEmailAndPassword(auth, ...ambil()); await sendEmailVerification(r.user); pesan('Akun dibuat. Cek email untuk verifikasi.', 6000); } catch (e) { pesan('Gagal daftar: ' + e.code); }
  };
  $('#lupa').onclick = async () => { try { await sendPasswordResetEmail(auth, ambil()[0]); pesan('Link reset sandi dikirim ke email.'); } catch (e) { pesan(e.code); } };
}

function layarTunggu(jenis) {
  layar.innerHTML = `<div class="kartu">${jenis === 'belum_verifikasi'
    ? 'Email belum diverifikasi. Buka email Anda, klik link verifikasi, lalu tekan tombol di bawah.'
    : jenis === 'nonaktif' ? 'Akun Anda dinonaktifkan oleh Admin.' : 'Email Anda belum diundang. Minta Admin menambahkan email Anda di menu Admin.'}
    <button class="utama" id="ulang">Coba lagi</button></div>`;
  $('#ulang').onclick = async () => { await pengguna.reload(); await pengguna.getIdToken(true); mulai(pengguna); };
}

// ================= NAVIGASI =================
const MENU = [
  ['beranda', '🏠', 'Beranda'], ['tren', '📈', 'Tren'], ['musim', '📅', 'Musiman'], ['banding', '⚖️', 'Banding'],
  ['kota', '🗺️', 'Kota'], ['input', '✍️', 'Tengkulak', true], ['perlu', '🛠️', 'Perlu', true], ['admin', '⚙️', 'Admin', 'admin'],
];
function tampilMenu() {
  const m = $('#menu'); m.hidden = false;
  m.innerHTML = MENU.filter(([, , , syarat]) => !syarat || (syarat === 'admin' ? profil.role === 'admin' : bolehIsi()))
    .map(([id, ik, nm]) => `<button data-l="${id}"><span>${ik}</span>${nm}</button>`).join('');
  m.querySelectorAll('button').forEach((b) => { b.onclick = () => buka(b.dataset.l); });
}
const LAYAR = {};
async function buka(id) {
  hapusGrafik();
  document.querySelectorAll('#menu button').forEach((b) => b.classList.toggle('aktif', b.dataset.l === id));
  layar.innerHTML = '<div class="kosong">Memuat…</div>';
  try { await LAYAR[id](); } catch (e) { console.error(e); layar.innerHTML = `<div class="kartu">Gagal memuat: ${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}

// ================= BERANDA =================
let wilayahBeranda = 'mlorah';
LAYAR.beranda = async () => {
  const cfg = await D.bacaConfig();
  const chip = katalog.wilayah.map((w) => `<button class="chip ${w.id === wilayahBeranda ? 'aktif' : ''}" data-w="${w.id}">${esc(w.nama)}</button>`).join('');
  const data = await D.terbaru({ wilayah: wilayahBeranda });
  let isi = '';
  for (const kel of ['Gabah', 'Bawang Merah', 'Cabai']) {
    const kom = katalog.komoditas.filter((k) => k.kelompok === kel).map((k) => k.id);
    const baris = data.filter((d) => kom.includes(d.komoditas))
      .sort((a, b) => kom.indexOf(a.komoditas) - kom.indexOf(b.komoditas) || a.sumber.localeCompare(b.sumber));
    if (!baris.length) { isi += `<div class="kartu"><h3>${kel}</h3><div class="ket">Belum ada data.</div></div>`; continue; }
    isi += `<div class="kartu ${wilayahBeranda === katalog.desa.id ? 'tengkulak' : ''}"><h3>${kel}</h3>${baris.map((b) => `
      <div class="baris"><div>${esc(KOM[b.komoditas].nama)}<div class="ket">${esc(namaSumber(b.sumber))} · ${esc(LEVEL[b.level] || b.level)} · ${b.tanggal}${b.metode === 'manual' ? '<span class="badge">manual</span>' : ''}</div></div>
      <div style="text-align:right"><div class="harga">${rupiah(b.harga)}</div><div class="ket">hari ${panah(b.chgHari)} · minggu ${panah(b.chgMinggu)}</div></div></div>`).join('')}</div>`;
  }
  // Tengkulak tertinggi hari ini
  let terbaik = '';
  if (wilayahBeranda === katalog.desa.id) {
    const ids = cfg.tengkulak.map((t) => t.id);
    const hariIni = D.hariIni();
    const per = {};
    data.filter((d) => ids.includes(d.sumber) && d.tanggal === hariIni).forEach((d) => { if (!per[d.komoditas] || d.harga > per[d.komoditas].harga) per[d.komoditas] = d; });
    const t = Object.values(per);
    if (t.length) terbaik = `<div class="kartu"><h3>🏆 Harga beli tertinggi hari ini</h3>${t.map((d) => `<div class="baris"><span>${esc(KOM[d.komoditas].nama)}</span><span><b>${esc(namaSumber(d.sumber))}</b> ${rupiah(d.harga)}</span></div>`).join('')}</div>`;
  }
  layar.innerHTML = `<div>${chip}</div>${terbaik}${isi}<p class="ket">Sumber: Bapanas, PIHPS BI, Siskaperbapo Jatim, BPS, dan input tengkulak desa.</p>`;
  layar.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { wilayahBeranda = b.dataset.w; buka('beranda'); }; });
};

// ================= TREN =================
const tren = { kom: 'bawang_merah', mode: 'harian', rentang: 30, level: 'produsen', wil: ['mlorah', 'nganjuk', 'jatim', 'nasional'], ma: false };
const WARNA = ['#2e7d32', '#1565c0', '#c62828', '#f9a825', '#6a1b9a', '#00838f', '#ef6c00', '#5d4037', '#ad1457', '#455a64', '#7cb342'];
LAYAR.tren = async () => {
  const cfg = await D.bacaConfig();
  const rentangOpsi = tren.mode === 'harian' ? [[7, '7 hari'], [30, '30 hari'], [90, '90 hari'], [365, '1 tahun'], [1095, '3 tahun']] : [[4, '4 minggu'], [12, '12 minggu'], [26, '26 minggu'], [52, '1 tahun'], [156, '3 tahun']];
  if (!rentangOpsi.some(([v]) => v === tren.rentang)) tren.rentang = rentangOpsi[1][0];
  layar.innerHTML = `
    <div class="kartu">
      <div class="grid2">
        <div><label>Komoditas</label><select id="k">${opsiKom(tren.kom)}</select></div>
        <div><label>Level harga pasar</label><select id="lv">${opsi(['produsen', 'grosir', 'konsumen'].map((l) => [l, LEVEL[l]]), tren.level)}</select></div>
        <div><label>Tampilan</label><select id="md">${opsi([['harian', 'Harian'], ['mingguan', 'Mingguan']], tren.mode)}</select></div>
        <div><label>Rentang</label><select id="rg">${opsi(rentangOpsi.map(([v, t]) => [String(v), t]), String(tren.rentang))}</select></div>
      </div>
      <label>Wilayah</label><div>${katalog.wilayah.map((w) => `<button class="chip ${tren.wil.includes(w.id) ? 'aktif' : ''}" data-w="${w.id}">${esc(w.nama)}</button>`).join('')}</div>
      ${tren.mode === 'harian' ? `<label><input type="checkbox" id="ma" style="width:auto" ${tren.ma ? 'checked' : ''}> Haluskan (rata-rata bergerak 7 hari)</label>` : ''}
    </div>
    <div class="kartu"><div class="wadah-grafik"><canvas id="c"></canvas></div><p class="ket">Titik berongga = data manual/tengkulak. Garis putus-putus = acuan HPP/HAP.</p></div>
    <div class="kartu" id="ringkas"></div>`;
  const ubah = (k, v) => { tren[k] = v; buka('tren'); };
  $('#k').onchange = (e) => ubah('kom', e.target.value);
  $('#lv').onchange = (e) => ubah('level', e.target.value);
  $('#md').onchange = (e) => ubah('mode', e.target.value);
  $('#rg').onchange = (e) => ubah('rentang', Number(e.target.value));
  if ($('#ma')) $('#ma').onchange = (e) => ubah('ma', e.target.checked);
  layar.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => ubah('wil', tren.wil.includes(b.dataset.w) ? tren.wil.filter((x) => x !== b.dataset.w) : [...tren.wil, b.dataset.w]); });
  if (!tren.wil.length) return;

  const kini = D.hariIni();
  const seri = new Map(); // label -> {tgl: {v, m}}
  const pilihSeri = (d) => (d.wilayah === katalog.desa.id ? d.level === 'tengkulak' : d.level === tren.level);
  const label = (d) => `${WIL[d.wilayah].nama}${d.wilayah === katalog.desa.id ? ' · ' + namaSumber(d.sumber) : ' · ' + namaSumber(d.sumber)}`;
  let sumbuX;
  if (tren.mode === 'harian') {
    const mulai = D.tambahHari(kini, -tren.rentang);
    const docs = await D.hargaBulanan(tren.kom, tren.wil, mulai.slice(0, 7));
    for (const d of docs.filter(pilihSeri)) {
      const l = label(d); if (!seri.has(l)) seri.set(l, {});
      for (const [t, v] of Object.entries(d.h || {})) if (t >= mulai && t <= kini) seri.get(l)[t] = { v, m: d.m?.[t] };
    }
    sumbuX = [...new Set([...seri.values()].flatMap((o) => Object.keys(o)))].sort();
  } else {
    const mulaiMinggu = D.mingguIso(D.tambahHari(kini, -7 * tren.rentang));
    const docs = await D.hargaMingguan(tren.kom, tren.wil, mulaiMinggu.slice(0, 4));
    for (const d of docs.filter(pilihSeri)) {
      const l = label(d); if (!seri.has(l)) seri.set(l, {});
      for (const [w, v] of Object.entries(d.w || {})) if (w >= mulaiMinggu) seri.get(l)[w] = { v: v.a, chg: v.chg, mn: v.mn, mx: v.mx };
    }
    sumbuX = [...new Set([...seri.values()].flatMap((o) => Object.keys(o)))].sort();
  }
  if (!sumbuX.length) { $('#ringkas').innerHTML = '<div class="kosong">Belum ada data untuk pilihan ini.</div>'; return; }

  const halus = (arr) => arr.map((_, i) => { const w = arr.slice(Math.max(0, i - 6), i + 1).filter((x) => x != null); return w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length) : null; });
  const datasets = [...seri.entries()].map(([l, o], i) => {
    let nilai = sumbuX.map((x) => o[x]?.v ?? null);
    if (tren.ma) nilai = halus(nilai);
    return {
      label: l, data: nilai, borderColor: WARNA[i % WARNA.length], backgroundColor: WARNA[i % WARNA.length], spanGaps: true, tension: 0.2, borderWidth: 2,
      pointRadius: sumbuX.length > 120 ? 0 : 2,
      pointStyle: sumbuX.map((x) => (['manual', 'tengkulak'].includes(o[x]?.m) ? 'rectRot' : 'circle')),
      pointBackgroundColor: sumbuX.map((x) => (['manual', 'tengkulak'].includes(o[x]?.m) ? '#fff' : WARNA[i % WARNA.length])),
    };
  });
  const a = cfg.acuan[tren.kom];
  if (a) datasets.push({ label: `${a.jenis} ${rupiah(a.harga)}`, data: sumbuX.map(() => a.harga), borderColor: '#9e9e9e', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 });
  grafik.push(new Chart($('#c'), {
    type: 'line', data: { labels: sumbuX, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${rupiah(c.parsed.y)}` } } },
      scales: { y: { ticks: { callback: (v) => (v / 1000) + 'rb' } }, x: { ticks: { maxTicksLimit: 8, font: { size: 10 } } } },
    },
  }));
  // Ringkasan perubahan per seri
  $('#ringkas').innerHTML = `<h3>Perubahan ${tren.mode === 'harian' ? 'harian' : 'mingguan'}</h3><table><tr><th>Seri</th><th class="r">Terakhir</th><th class="r">vs sebelumnya</th><th class="r">vs awal</th></tr>${
    [...seri.entries()].map(([l, o]) => {
      const k = Object.keys(o).sort(); if (!k.length) return '';
      const akhir = o[k[k.length - 1]].v; const sblm = k.length > 1 ? o[k[k.length - 2]].v : null; const awal = o[k[0]].v;
      const p = (x, y) => (x && y ? Math.round(((x - y) / y) * 1000) / 10 : null);
      return `<tr><td>${esc(l)}</td><td class="r">${rupiah(akhir)}</td><td class="r">${panah(p(akhir, sblm))}</td><td class="r">${panah(p(akhir, awal))}</td></tr>`;
    }).join('')}</table>`;
};

// ================= MUSIMAN =================
const musim = { kom: 'bawang_merah', wil: 'nganjuk', level: 'produsen' };
LAYAR.musim = async () => {
  layar.innerHTML = `<div class="kartu"><div class="grid2">
      <div><label>Komoditas</label><select id="k">${opsiKom(musim.kom)}</select></div>
      <div><label>Wilayah</label><select id="w">${opsi(katalog.wilayah.map((w) => [w.id, w.nama]), musim.wil)}</select></div></div>
      ${musim.wil === katalog.desa.id ? '' : `<label>Level</label><select id="lv">${opsi(['produsen', 'grosir', 'konsumen'].map((l) => [l, LEVEL[l]]), musim.level)}</select>`}
    </div><div class="kartu"><h3>Rata-rata bulanan per tahun</h3><div class="wadah-grafik"><canvas id="c"></canvas></div><p class="ket">Membantu melihat pola panen raya & paceklik dari tahun ke tahun.</p></div>`;
  $('#k').onchange = (e) => { musim.kom = e.target.value; buka('musim'); };
  $('#w').onchange = (e) => { musim.wil = e.target.value; buka('musim'); };
  if ($('#lv')) $('#lv').onchange = (e) => { musim.level = e.target.value; buka('musim'); };
  const docs = (await D.hargaBulanan(musim.kom, [musim.wil], katalog.mulaiHistoris.slice(0, 7)))
    .filter((d) => (musim.wil === katalog.desa.id ? d.sumber === 'desa' : d.level === musim.level));
  const perTahun = {}; // th -> bulan -> [nilai]
  for (const d of docs) for (const [t, v] of Object.entries(d.h || {})) {
    const [th, bl] = t.split('-'); ((perTahun[th] ||= {})[Number(bl)] ||= []).push(v);
  }
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const ds = Object.keys(perTahun).sort().map((th, i) => ({
    label: th, borderColor: WARNA[i], backgroundColor: WARNA[i], spanGaps: true, tension: 0.3,
    data: bulan.map((_, b) => { const a = perTahun[th][b + 1]; return a ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; }),
  }));
  if (!ds.length) { $('#c').replaceWith(Object.assign(document.createElement('div'), { className: 'kosong', textContent: 'Belum ada data historis.' })); return; }
  grafik.push(new Chart($('#c'), { type: 'line', data: { labels: bulan, datasets: ds }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${rupiah(c.parsed.y)}` } } }, scales: { y: { ticks: { callback: (v) => (v / 1000) + 'rb' } } } } }));
};

// ================= PERBANDINGAN =================
let kmBanding = 'bawang_merah';
LAYAR.banding = async () => {
  const data = await D.terbaru({ komoditas: kmBanding });
  const desa = data.find((d) => d.sumber === 'desa' && d.wilayah === katalog.desa.id);
  const tk = data.filter((d) => d.wilayah === katalog.desa.id && d.sumber !== 'desa');
  const pasar = data.filter((d) => d.wilayah !== katalog.desa.id && d.level === 'produsen')
    .sort((a, b) => katalog.wilayah.findIndex((w) => w.id === a.wilayah) - katalog.wilayah.findIndex((w) => w.id === b.wilayah));
  const selisih = (h) => (desa && h ? `${rupiah(desa.harga - h)} (${Math.round(((desa.harga - h) / h) * 1000) / 10}%)` : '–');
  layar.innerHTML = `<div class="kartu"><label>Komoditas</label><select id="k">${opsiKom(kmBanding)}</select></div>
    <div class="kartu tengkulak"><h3>Harga tengkulak Desa Mlorah</h3>
      ${tk.map((d) => `<div class="baris"><span>${esc(namaSumber(d.sumber))}<div class="ket">${d.tanggal}</div></span><span class="harga">${rupiah(d.harga)}</span></div>`).join('') || '<div class="ket">Belum ada input.</div>'}
      <div class="baris"><b>Rata-rata desa</b><span class="harga">${rupiah(desa?.harga)}</span></div></div>
    <div class="kartu"><h3>Desa dibanding harga produsen</h3><table><tr><th>Wilayah</th><th class="r">Harga</th><th class="r">Selisih desa</th></tr>
      ${pasar.map((p) => `<tr><td>${esc(WIL[p.wilayah].nama)}<div class="ket">${esc(namaSumber(p.sumber))} · ${p.tanggal}</div></td><td class="r">${rupiah(p.harga)}</td><td class="r">${selisih(p.harga)}</td></tr>`).join('') || '<tr><td colspan="3" class="ket">Belum ada data produsen.</td></tr>'}
    </table><p class="ket">Selisih negatif = tengkulak membeli lebih murah dari harga produsen di wilayah itu.</p></div>`;
  $('#k').onchange = (e) => { kmBanding = e.target.value; buka('banding'); };
};

// ================= TABEL KOTA =================
const kota = { kom: 'bawang_merah', level: 'konsumen' };
LAYAR.kota = async () => {
  const data = (await D.terbaru({ komoditas: kota.kom, level: kota.level })).sort((a, b) => b.harga - a.harga);
  layar.innerHTML = `<div class="kartu"><div class="grid2">
      <div><label>Komoditas</label><select id="k">${opsiKom(kota.kom)}</select></div>
      <div><label>Level</label><select id="lv">${opsi(['produsen', 'grosir', 'konsumen'].map((l) => [l, LEVEL[l]]), kota.level)}</select></div></div></div>
    <div class="kartu"><table><tr><th>Wilayah</th><th class="r">Harga</th><th class="r">Hari</th><th class="r">Minggu</th></tr>
    ${data.map((d) => `<tr><td>${esc(WIL[d.wilayah]?.nama || d.wilayah)}<div class="ket">${esc(namaSumber(d.sumber))} · ${d.tanggal}</div></td><td class="r harga">${rupiah(d.harga)}</td><td class="r">${panah(d.chgHari)}</td><td class="r">${panah(d.chgMinggu)}</td></tr>`).join('') || '<tr><td colspan="4" class="kosong">Belum ada data.</td></tr>'}
    </table></div>`;
  $('#k').onchange = (e) => { kota.kom = e.target.value; buka('kota'); };
  $('#lv').onchange = (e) => { kota.level = e.target.value; buka('kota'); };
};

// ================= INPUT TENGKULAK =================
LAYAR.input = async () => {
  const cfg = await D.bacaConfig();
  layar.innerHTML = `<div class="kartu tengkulak"><h3>Input harga tengkulak – Desa Mlorah</h3>
      <div class="grid2">
        <div><label>Tanggal</label><input id="tgl" type="date" value="${D.hariIni()}" max="${D.hariIni()}"></div>
        <div><label>Interval</label><select id="int">${opsi([['harian', 'Harian'], ['mingguan', 'Mingguan']], 'harian')}</select></div>
      </div>
      <label>Tengkulak</label><select id="tk">${opsi(cfg.tengkulak.map((t) => [t.id, `${t.id} – ${t.nama}`]))}</select>
      <label>Komoditas</label><select id="k">${opsiKom('gabah_gkp')}</select>
      <label>Kualitas / keterangan barang</label><input id="kual" placeholder="mis. GKP basah, bawang rogol, cabai super">
      <label>Harga beli (Rp/kg)</label><input id="h" type="number" inputmode="numeric" placeholder="contoh 6500">
      <label>Catatan</label><input id="cat" placeholder="opsional">
      <button class="utama" id="simpan">Simpan</button></div>
    <div class="kartu"><h3>Input 7 hari terakhir</h3><div id="riwayat" class="ket">Memuat…</div></div>`;
  $('#simpan').onclick = async () => {
    const e = { tanggal: $('#tgl').value, interval: $('#int').value, tengkulak: $('#tk').value, komoditas: $('#k').value, kualitas: $('#kual').value.trim(), harga: Number($('#h').value), catatan: $('#cat').value.trim() };
    if (!e.tanggal || !(e.harga > 0)) return pesan('Isi tanggal dan harga dengan benar.');
    const lama = (await D.terbaru({ sumber: e.tengkulak, komoditas: e.komoditas }).catch(() => []))[0];
    if (lama && Math.abs(e.harga - lama.harga) / lama.harga * 100 > cfg.ambang.validasiInputPersen
      && !confirm(`Harga ${rupiah(e.harga)} jauh berbeda dari input terakhir ${rupiah(lama.harga)}. Yakin benar?`)) return;
    $('#simpan').disabled = true;
    try { await D.simpanTengkulak(e, pengguna); pesan(navigator.onLine ? 'Tersimpan ✔' : 'Tersimpan di HP, akan dikirim saat online'); $('#h').value = ''; $('#cat').value = ''; muatRiwayat(); } catch (er) { pesan('Gagal: ' + er.message); }
    $('#simpan').disabled = false;
  };
  const muatRiwayat = async () => {
    const r = await D.entriTerakhir(30).catch(() => []);
    $('#riwayat').innerHTML = r.length ? `<table>${r.map((x) => `<tr><td>${x.tanggal}<div class="ket">${esc(x.metode === 'tengkulak' ? namaSumber(x.tengkulak) : 'Manual ' + namaSumber(x.sumber) + ' ' + (WIL[x.wilayah]?.nama || ''))}</div></td><td>${esc(KOM[x.komoditas]?.nama)}<div class="ket">${esc(x.kualitas || x.catatan || '')}</div></td><td class="r">${rupiah(x.harga)}</td></tr>`).join('')}</table>` : 'Belum ada.';
  };
  muatRiwayat();
};

// ================= PERLU DIISI (manual pengganti) =================
LAYAR.perlu = async () => {
  const hari = [D.hariIni(), D.tambahHari(D.hariIni(), -1), D.tambahHari(D.hariIni(), -2)];
  const slot = [];
  for (const t of hari) {
    const st = await D.statusHari(t);
    for (const [k, v] of Object.entries(st)) if (['MENUNGGU_MANUAL', 'GAGAL'].includes(v)) { const [sumber, wilayah, level] = k.split('~'); slot.push({ t, sumber, wilayah, level, v }); }
  }
  layar.innerHTML = `<div class="kartu"><h3>Data otomatis yang gagal</h3>${slot.length
    ? slot.map((s, i) => `<div class="baris"><div>${esc(namaSumber(s.sumber))} · ${esc(WIL[s.wilayah]?.nama)} · ${esc(LEVEL[s.level])}<div class="ket">${s.t} · ${s.v === 'GAGAL' ? 'akan dicoba ulang 15:00' : 'menunggu input manual'}</div></div><button class="kedua" data-i="${i}">Isi</button></div>`).join('')
    : '<div class="ket">Tidak ada. Semua data otomatis berhasil diambil 👍</div>'}</div>
    <div class="kartu"><h3>Isi manual bebas</h3><p class="ket">Untuk mengisi data pasar yang tidak ada di daftar (misalnya dari papan harga pasar).</p><button class="kedua" id="bebas">Isi manual</button></div>
    <div id="form"></div>`;
  const form = (s) => {
    $('#form').innerHTML = `<div class="kartu"><h3>Input manual pengganti</h3>
      <div class="grid2"><div><label>Tanggal</label><input id="tgl" type="date" value="${s.t}" max="${D.hariIni()}"></div>
      <div><label>Sumber</label><select id="sb">${opsi(D.SUMBER_WEB.map((x) => [x, namaSumber(x)]), s.sumber)}</select></div>
      <div><label>Wilayah</label><select id="wl">${opsi(katalog.wilayah.filter((w) => w.id !== katalog.desa.id).map((w) => [w.id, w.nama]), s.wilayah)}</select></div>
      <div><label>Level</label><select id="lv">${opsi(['produsen', 'grosir', 'konsumen'].map((l) => [l, LEVEL[l]]), s.level)}</select></div></div>
      ${katalog.komoditas.map((k) => `<label>${esc(k.nama)} (Rp/kg)</label><input type="number" inputmode="numeric" data-k="${k.id}" placeholder="kosongkan jika tidak ada">`).join('')}
      <button class="utama" id="simpanM">Simpan</button></div>`;
    $('#form').scrollIntoView({ behavior: 'smooth' });
    $('#simpanM').onclick = async () => {
      const harga = {}; layar.querySelectorAll('[data-k]').forEach((i) => { if (Number(i.value) > 0) harga[i.dataset.k] = Number(i.value); });
      if (!Object.keys(harga).length) return pesan('Isi minimal satu harga.');
      $('#simpanM').disabled = true;
      try { await D.simpanManual({ sumber: $('#sb').value, wilayah: $('#wl').value, level: $('#lv').value, tanggal: $('#tgl').value, harga }, pengguna); pesan('Tersimpan ✔'); buka('perlu'); } catch (e) { pesan('Gagal: ' + e.message); $('#simpanM').disabled = false; }
    };
  };
  layar.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => form(slot[b.dataset.i]); });
  $('#bebas').onclick = () => form({ t: D.hariIni(), sumber: 'siskaperbapo', wilayah: 'nganjuk', level: 'konsumen' });
};

// ================= ADMIN =================
LAYAR.admin = async () => {
  const cfg = await D.bacaConfig(true);
  const { users, undangan } = await D.daftarUser();
  const peran = [['viewer', 'Viewer (lihat)'], ['entry', 'Entry (lihat + isi)'], ['admin', 'Admin']];
  layar.innerHTML = `
    <div class="kartu"><h3>Undang pengguna</h3>
      <label>Email</label><input id="ue" type="email"><label>Nama</label><input id="un">
      <label>Peran</label><select id="ur">${opsi(peran, 'viewer')}</select>
      <button class="utama" id="undang">Undang</button>
      <p class="ket">Setelah diundang, pengguna memasang aplikasi lalu memilih "Daftar akun baru" dengan email yang sama.</p></div>
    <div class="kartu"><h3>Pengguna</h3>${users.map((u) => `<div class="baris"><div>${esc(u.nama)}<div class="ket">${esc(u.email)}</div></div>
      <div><select data-uid="${u.uid}" data-f="role" style="width:auto">${opsi(peran, u.role)}</select>
      <label style="margin:4px 0"><input type="checkbox" style="width:auto" data-uid="${u.uid}" data-f="aktif" ${u.aktif ? 'checked' : ''}> aktif</label></div></div>`).join('')}
      ${undangan.filter((i) => !users.some((u) => u.email === i.email)).map((i) => `<div class="baris"><div>${esc(i.nama)}<div class="ket">${esc(i.email)} · diundang (${esc(i.role)})</div></div><button class="kedua" data-hapus="${esc(i.email)}">Batal</button></div>`).join('')}</div>
    <div class="kartu"><h3>📶 Ambil data lewat HP</h3>
      <p class="ket">Bapanas & Siskaperbapo menolak server luar negeri, jadi data diambil memakai internet HP ini. ${HP.bisaDariHp() ? '' : '<b>Hanya berfungsi di aplikasi Android (APK), bukan di browser.</b>'}</p>
      <div class="grid2"><button class="kedua" id="ujiSumber">🔍 Uji Sumber</button><button class="kedua" id="sinkronSkrg">🔄 Sinkron sekarang</button></div>
      <div id="hasilHp" class="ket" style="margin-top:8px"></div></div>
    <div class="kartu"><h3>Nama tengkulak</h3>${cfg.tengkulak.map((t) => `<label>${t.id}</label><input data-tk="${t.id}" value="${esc(t.nama)}">`).join('')}
      <button class="kedua" id="simpanTk" style="margin-top:8px">Simpan nama</button></div>
    <div class="kartu"><h3>Acuan HPP / HAP (Rp/kg)</h3><p class="ket">${esc(katalog.acuan.catatan)}</p>
      ${Object.entries(cfg.acuan).filter(([k]) => KOM[k]).map(([k, a]) => `<label>${esc(KOM[k].nama)} – ${a.jenis} (${esc(LEVEL[a.level])})</label><input type="number" data-ac="${k}" value="${a.harga}">`).join('')}
      <label>Ambang peringatan harian (%)</label><input type="number" id="amh" value="${cfg.ambang.harianPersen}">
      <label>Ambang peringatan mingguan (%)</label><input type="number" id="amm" value="${cfg.ambang.mingguanPersen}">
      <button class="kedua" id="simpanAc" style="margin-top:8px">Simpan acuan</button></div>`;
  const kotak = $('#hasilHp');
  $('#ujiSumber').onclick = async () => {
    if (!HP.bisaDariHp()) return pesan('Buka lewat aplikasi Android (APK)');
    $('#ujiSumber').disabled = true;
    try {
      const h = await HP.ujiSumber(pengguna, (t) => { kotak.textContent = t; });
      kotak.innerHTML = h.map((x) => `<div class="baris"><span>${esc(x.id)}</span><span>${x.galat ? '❌ ' + esc(x.galat).slice(0, 60) : `HTTP ${x.status} · ${x.panjang} karakter${x.js ? ` · ${x.js.length} file JS` : ''}`}</span></div>`).join('')
        + '<p>✅ Hasil uji tersimpan. Kabari Claude: "uji sumber sudah".</p>';
    } catch (e) { kotak.textContent = 'Gagal: ' + e.message; }
    $('#ujiSumber').disabled = false;
  };
  $('#sinkronSkrg').onclick = async () => {
    if (!HP.bisaDariHp()) return pesan('Buka lewat aplikasi Android (APK)');
    $('#sinkronSkrg').disabled = true;
    try { const r = await HP.sinkronHp(pengguna, { paksa: true, lapor: (t) => { kotak.textContent = t; } }); kotak.textContent = r.length ? r.join(' · ') : 'Belum ada sumber HP yang aktif.'; }
    catch (e) { kotak.textContent = 'Gagal: ' + e.message; }
    $('#sinkronSkrg').disabled = false;
  };
  $('#undang').onclick = async () => {
    const email = $('#ue').value.trim(); if (!email.includes('@')) return pesan('Email tidak valid');
    await D.undang(email, $('#un').value.trim() || email, $('#ur').value); pesan('Undangan dibuat ✔'); buka('admin');
  };
  layar.querySelectorAll('[data-uid]').forEach((el) => {
    el.onchange = async () => {
      if (el.dataset.uid === pengguna.uid) { pesan('Tidak bisa mengubah akun sendiri'); return buka('admin'); }
      await D.ubahUser(el.dataset.uid, { [el.dataset.f]: el.type === 'checkbox' ? el.checked : el.value }); pesan('Diperbarui ✔');
    };
  });
  layar.querySelectorAll('[data-hapus]').forEach((b) => { b.onclick = async () => { await D.hapusUndangan(b.dataset.hapus); buka('admin'); }; });
  $('#simpanTk').onclick = async () => {
    await D.simpanConfig({ tengkulak: cfg.tengkulak.map((t) => ({ id: t.id, nama: $(`[data-tk="${t.id}"]`).value.trim() || t.id })) }); pesan('Tersimpan ✔');
  };
  $('#simpanAc').onclick = async () => {
    const acuan = {}; layar.querySelectorAll('[data-ac]').forEach((i) => { acuan[i.dataset.ac] = { ...cfg.acuan[i.dataset.ac], harga: Number(i.value) }; });
    await D.simpanConfig({ acuan, ambang: { ...cfg.ambang, harianPersen: Number($('#amh').value), mingguanPersen: Number($('#amm').value) } }); pesan('Tersimpan ✔');
  };
};

// ================= NOTIFIKASI HP =================
async function aktifkanPush() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await PushNotifications.createChannel({ id: 'harga', name: 'Harga', importance: 4, sound: 'default' });
    const izin = await PushNotifications.requestPermissions();
    if (izin.receive !== 'granted') return;
    await PushNotifications.removeAllListeners();
    PushNotifications.addListener('registration', (t) => D.simpanTokenPush(pengguna.uid, t.value).catch(console.error));
    PushNotifications.addListener('pushNotificationReceived', (n) => pesan(`${n.title}: ${n.body}`, 6000));
    PushNotifications.addListener('pushNotificationActionPerformed', (a) => { const l = a.notification.data?.layar; if (LAYAR[l]) buka(l); });
    await PushNotifications.register();
  } catch (e) { console.warn('Push gagal', e); }
}

// ================= MULAI =================
async function mulai(user) {
  pengguna = user;
  if (!user) { profil = null; return layarLogin(); }
  $('#tombolKeluar').hidden = false;
  layar.innerHTML = '<div class="kosong">Memuat profil…</div>';
  try { profil = await D.muatProfil(user); } catch (e) { layar.innerHTML = `<div class="kartu">Gagal memuat profil: ${esc(e.message)}</div>`; return; }
  if (['belum_verifikasi', 'belum_diundang'].includes(profil.role)) return layarTunggu(profil.role);
  if (!profil.aktif) return layarTunggu('nonaktif');
  await D.bacaConfig();
  tampilMenu();
  aktifkanPush();
  buka('beranda');
  // Sinkron otomatis lewat HP, maksimal sekali sehari per sumber (Admin/Entry saja)
  if (bolehIsi() && HP.bisaDariHp()) {
    HP.sinkronHp(pengguna).then((r) => { if (r.length) pesan('Data diperbarui: ' + r.join(' · '), 5000); }).catch((e) => console.warn('sinkron HP', e));
  }
}
$('#tombolKeluar').onclick = () => signOut(auth);
if (konfigurasiAda) onAuthStateChanged(auth, mulai); else layarLogin();
