// BPS Web API: rata-rata harga gabah bulanan di tingkat petani (var 1034, nasional).
// Catatan BPS: tabel diskontinu sejak Januari 2025 (Survei Harga Produsen Gabah dihentikan),
// jadi data tersedia sampai Desember 2024. Disimpan pada tanggal 1 tiap bulan.
import { sumberConfig } from '../lib/katalog.js';
import { isiTemplate } from './umum.js';

export async function ambilBps({ wilayah, tahun }) {
  const cfg = sumberConfig.sumber.bps;
  const key = process.env.BPS_API_KEY;
  if (!key || !cfg.var) throw new Error('BPS belum dikonfigurasi (BPS_API_KEY / var kosong)');
  const th = String(tahun - 1900);
  const url = isiTemplate(cfg.url, { domain: cfg.domain[wilayah], var: cfg.var, th, key });
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  const j = await res.json();
  const dc = j.datacontent || {};
  const turvar = String(j.turvar?.[0]?.val ?? '0');
  const rows = [];
  for (const [vervar, komoditas] of Object.entries(cfg.vervar)) {
    for (let bln = 1; bln <= 12; bln++) {
      const nilai = dc[`${vervar}${cfg.var}${turvar}${th}${bln}`];
      if (nilai == null || !(Number(nilai) > 0)) continue;
      rows.push({ tanggal: `${tahun}-${String(bln).padStart(2, '0')}-01`, sumber: 'bps', komoditas, level: 'produsen', wilayah, harga: Number(nilai) });
    }
  }
  return rows;
}
