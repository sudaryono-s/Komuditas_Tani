// Uji coba semua sumber (tanpa menulis ke database). Hasil dibaca di log GitHub Actions.
// Tidak butuh secret Firebase.
import { ambilMentah } from '../sources/umum.js';
import { ekstrakJson, ekstrakHtml } from '../lib/ekstrak.js';
import { sumberConfig } from '../lib/katalog.js';
import { hariIni, tambahHari } from '../lib/tanggal.js';

const tgl = process.argv.find((a) => a.startsWith('--tanggal='))?.split('=')[1] || tambahHari(hariIni(), -1);
for (const [id, cfg] of Object.entries(sumberConfig.sumber)) {
  if (cfg.format === 'bps') continue;
  const daftarW = process.env.CEK_REF_SAJA ? [] : [...new Set([cfg.wilayah[0], cfg.wilayah.includes('jatim') ? 'jatim' : null, cfg.wilayah.includes('nganjuk') ? 'nganjuk' : null].filter(Boolean))];
  for (const wilayah of daftarW) for (const level of Object.keys(cfg.level)) {
    const kb = cfg.kodeWilayah?.[wilayah]?.kab; if (kb && typeof kb === 'object' && !kb[level]) continue;
    console.log(`\n========== ${id} | ${wilayah} | ${level} | ${tgl} ==========`);
    try {
      const m = await ambilMentah(id, { wilayah, level, mulai: tgl, selesai: tgl });
      console.log(`URL: ${m.url}\nHTTP ${m.status} | ${m.contentType} | ${m.teks.length} karakter`);
      console.log('Cuplikan:', m.teks.slice(0, 1200).replace(/\s+/g, ' '));
      let rows = [];
      try { rows = cfg.format === 'html' ? ekstrakHtml(m.teks, tgl) : ekstrakJson(JSON.parse(m.teks), tgl); } catch (e) { console.log('Gagal urai:', e.message); }
      console.log(`Terbaca ${rows.length} harga:`, JSON.stringify(rows.slice(0, 10)));
    } catch (e) {
      console.log('GAGAL:', e.message, e.cause?.code || '');
    }
  }
}

// Daftar referensi (kode wilayah, alamat API) untuk membantu konfigurasi
for (const [id, cfg] of Object.entries(sumberConfig.sumber)) {
  for (const ref of cfg.referensi || []) {
    console.log(`\n---------- REFERENSI ${id}: ${ref.url}`);
    try {
      const res = await fetch(ref.url, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', Accept: 'application/json, text/html, */*' }, signal: AbortSignal.timeout(30000) });
      const teks = await res.text();
      console.log(`HTTP ${res.status} | ${res.headers.get('content-type')} | ${teks.length} karakter`);
      if (ref.cari) console.log([...new Set(teks.match(new RegExp(ref.cari, 'g')) || [])].slice(0, 40).join('\n') || '(tidak ditemukan)');
      else console.log(teks.slice(0, 4000).replace(/\s+/g, ' '));
    } catch (e) { console.log('GAGAL:', e.message, e.cause?.code || ''); }
  }
}

// BPS: cari ID variabel harga gabah (butuh secret BPS_API_KEY)
if (process.env.BPS_API_KEY) {
  for (const domain of ['0000', '3500']) {
    const url = `https://webapi.bps.go.id/v1/api/list/model/var/domain/${domain}/key/${process.env.BPS_API_KEY}?keyword=gabah`;
    console.log(`\n---------- BPS variabel 'gabah' domain ${domain}`);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const teks = await res.text(); let j = {};
      try { j = JSON.parse(teks); } catch { console.log('Bukan JSON:', teks.slice(0, 300)); }
      console.log(`HTTP ${res.status} | status ${j.status} | ${j['data-availability']}`);
      for (const v of (j.data?.[1] || [])) console.log(`var ${v.var_id} | ${v.title} | ${v.unit || ''} | subjek: ${v.sub_name || ''}`);
    } catch (e) { console.log('GAGAL:', e.message, e.cause?.code || ''); }
  }
  // Struktur data variabel gabah (tahun 2025 = th 125)
  for (const v of ['1034', '1047']) {
    console.log(`\n---------- BPS data var ${v} th 125`);
    try {
      const res = await fetch(`https://webapi.bps.go.id/v1/api/list/model/data/domain/0000/var/${v}/th/125/key/${process.env.BPS_API_KEY}`, { signal: AbortSignal.timeout(30000) });
      const j = await res.json();
      console.log('status', j.status, j['data-availability']);
      for (const k of ['var', 'vervar', 'turvar', 'tahun', 'turtahun', 'labelvervar']) console.log(k, JSON.stringify(j[k]).slice(0, 1500));
      const dc = Object.entries(j.datacontent || {}); console.log('datacontent', dc.length, JSON.stringify(dc.slice(0, 25)));
    } catch (e) { console.log('GAGAL:', e.message); }
  }
} else console.log('\n(BPS_API_KEY belum diisi, cek BPS dilewati)');
