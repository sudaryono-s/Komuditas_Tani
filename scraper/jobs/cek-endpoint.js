// Uji coba semua sumber (tanpa menulis ke database). Hasil dibaca di log GitHub Actions.
// Tidak butuh secret Firebase.
import { ambilMentah } from '../sources/umum.js';
import { ekstrakJson, ekstrakHtml } from '../lib/ekstrak.js';
import { sumberConfig } from '../lib/katalog.js';
import { hariIni, tambahHari } from '../lib/tanggal.js';

const tgl = process.argv.find((a) => a.startsWith('--tanggal='))?.split('=')[1] || tambahHari(hariIni(), -1);
for (const [id, cfg] of Object.entries(sumberConfig.sumber)) {
  if (cfg.format === 'bps') continue;
  const wilayah = cfg.wilayah.includes('nganjuk') ? 'nganjuk' : cfg.wilayah[0];
  for (const level of Object.keys(cfg.level)) {
    console.log(`\n========== ${id} | ${wilayah} | ${level} | ${tgl} ==========`);
    try {
      const m = await ambilMentah(id, { wilayah, level, mulai: tgl, selesai: tgl });
      console.log(`URL: ${m.url}\nHTTP ${m.status} | ${m.contentType} | ${m.teks.length} karakter`);
      console.log('Cuplikan:', m.teks.slice(0, 1200).replace(/\s+/g, ' '));
      let rows = [];
      try { rows = cfg.format === 'html' ? ekstrakHtml(m.teks, tgl) : ekstrakJson(JSON.parse(m.teks), tgl); } catch (e) { console.log('Gagal urai:', e.message); }
      console.log(`Terbaca ${rows.length} harga:`, JSON.stringify(rows.slice(0, 10)));
    } catch (e) {
      console.log('GAGAL:', e.message);
    }
  }
}
