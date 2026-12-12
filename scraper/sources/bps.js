// BPS Web API: harga gabah bulanan. Disimpan pada tanggal 1 tiap bulan.
import { sumberConfig } from '../lib/katalog.js';
import { isiTemplate } from './umum.js';

export async function ambilBps({ wilayah, tahun }) {
  const cfg = sumberConfig.sumber.bps;
  const key = process.env.BPS_API_KEY;
  if (!key || !cfg.var) throw new Error('BPS belum dikonfigurasi (BPS_API_KEY / var kosong)');
  const url = isiTemplate(cfg.url, { domain: cfg.domain[wilayah], var: cfg.var, th: String(tahun - 1900), key });
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  const j = await res.json();
  if (j['data-availability'] !== 'available') return [];
  const turvar = Object.fromEntries((j.turvar || []).map((t) => [String(t.val), t.label]));
  const rows = [];
  for (const [kunci, nilai] of Object.entries(j.datacontent || {})) {
    // kunci = vervar + var + turvar + tahun + turtahun; turtahun 1..12 = bulan
    for (const [kodeTv, label] of Object.entries(turvar)) {
      const kom = Object.entries(cfg.turvar).find(([k]) => label.toUpperCase().includes(k))?.[1];
      if (!kom || !kunci.includes(String(cfg.var) + kodeTv)) continue;
      const bulan = Number(kunci.slice(-2)) || Number(kunci.slice(-1));
      if (bulan < 1 || bulan > 12) continue;
      rows.push({ tanggal: `${tahun}-${String(bulan).padStart(2, '0')}-01`, sumber: 'bps', komoditas: kom, level: 'produsen', wilayah, harga: Number(nilai) });
    }
  }
  return rows;
}
