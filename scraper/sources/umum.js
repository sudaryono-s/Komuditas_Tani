// Pengambil data generik berbasis konfigurasi (sumber.config.json).
import { sumberConfig } from '../lib/katalog.js';
import { ekstrakJson, ekstrakHtml } from '../lib/ekstrak.js';
import { keDMY } from '../lib/tanggal.js';

const UA = 'Mozilla/5.0 (Linux; Android 14) MonitorHargaTani/1.0';

export function isiTemplate(tpl, v) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(v[k] ?? '').replace(/%2F/g, '/'));
}

// Kode wilayah; 'kab' boleh berupa objek per level, mis. { produsen: "120" }
export function kode(cfg, wilayah, level) {
  const k = { ...(sumberConfig.kodeWilayahBps[wilayah] || {}), ...(cfg.kodeWilayah?.[wilayah] || {}) };
  if (k.kab && typeof k.kab === 'object') k.kab = k.kab[level];
  return k;
}

export async function ambilMentah(idSumber, { wilayah, level, mulai, selesai }) {
  const cfg = sumberConfig.sumber[idSumber];
  const rentang = mulai !== selesai && cfg.urlRentang;
  const v = {
    ...kode(cfg, wilayah, level), level: cfg.level[level],
    tgl: selesai, tglDMY: keDMY(selesai), mulai, selesai, mulaiDMY: keDMY(mulai), selesaiDMY: keDMY(selesai),
  };
  const url = isiTemplate(rentang ? cfg.urlRentang : cfg.url, v);
  const opsi = { method: cfg.metode || 'GET', headers: { 'User-Agent': UA, Accept: 'application/json, text/html' }, signal: AbortSignal.timeout(30000) };
  if (cfg.body) {
    opsi.body = isiTemplate(cfg.body, v);
    opsi.headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }
  const res = await fetch(url, opsi);
  const teks = await res.text();
  return { url, status: res.status, contentType: res.headers.get('content-type') || '', teks };
}

// Kembalikan baris: { tanggal, sumber, komoditas, level, wilayah, harga }
export async function ambil(idSumber, q) {
  const cfg = sumberConfig.sumber[idSumber];
  const m = await ambilMentah(idSumber, q);
  if (m.status !== 200) throw new Error(`HTTP ${m.status} dari ${idSumber}`);
  let baris;
  if (cfg.format === 'html' || !/json/.test(m.contentType) && m.teks.trim().startsWith('<')) {
    baris = ekstrakHtml(m.teks, q.selesai);
  } else {
    baris = ekstrakJson(JSON.parse(m.teks), q.selesai);
  }
  return baris
    .filter((b) => b.tanggal >= q.mulai && b.tanggal <= q.selesai)
    .map((b) => ({ ...b, sumber: idSumber, level: q.level, wilayah: q.wilayah }));
}
