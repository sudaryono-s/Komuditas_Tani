// Pengurai "pintar" untuk respons JSON atau tabel HTML dari situs harga.
// Karena format tiap situs bisa berubah, pengurai mencari nama komoditas
// (berdasarkan alias di katalog) lalu mengambil angka harga di dekatnya.
import * as cheerio from 'cheerio';
import { katalog } from './katalog.js';

const daftarAlias = katalog.komoditas
  .flatMap((k) => k.alias.map((a) => ({ id: k.id, alias: a.toLowerCase() })))
  .sort((a, b) => b.alias.length - a.alias.length);

export function cocokKomoditas(teks) {
  if (typeof teks !== 'string') return null;
  const t = ' ' + teks.toLowerCase().replace(/\s+/g, ' ') + ' ';
  for (const { id, alias } of daftarAlias) {
    if (alias.length <= 3 ? new RegExp(`\\b${alias}\\b`).test(t) : t.includes(alias)) return id;
  }
  return null;
}

export function angka(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/rp/gi, '').replace(/\s/g, '');
  if (!/\d/.test(s)) return null;
  // Format Inggris dengan koma ribuan: 16,400 atau 1,234,500 (dipakai PIHPS)
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  // Format Indonesia: 25.000 atau 25.000,50
  const n = Number(s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

const POLA_TANGGAL = [
  [/^(\d{4})-(\d{2})-(\d{2})/, (m) => `${m[1]}-${m[2]}-${m[3]}`],
  [/^(\d{2})\/(\d{2})\/(\d{4})$/, (m) => `${m[3]}-${m[2]}-${m[1]}`],
  [/^(\d{2})-(\d{2})-(\d{4})$/, (m) => `${m[3]}-${m[2]}-${m[1]}`],
];
export function keIso(teks) {
  if (typeof teks !== 'string') return null;
  for (const [re, f] of POLA_TANGGAL) { const m = teks.trim().match(re); if (m) return f(m); }
  return null;
}

const FIELD_HARGA = ['harga', 'price', 'today', 'harga_hari_ini', 'hargahariini', 'nilai', 'value', 'rata_rata', 'average', 'avg', 'geomean'];
const FIELD_NAMA = ['name', 'nama', 'komoditas', 'commodity', 'nama_komoditas', 'name_komoditas'];
const FIELD_TGL = ['date', 'tanggal', 'period_date', 'tgl'];
const HARGA_MASUK_AKAL = (n) => n != null && n >= 1000 && n <= 500000;

// Hasil: [{ komoditas, tanggal, harga }]
export function ekstrakJson(data, tanggalDefault) {
  const hasil = [];
  const kunjungi = (o) => {
    if (Array.isArray(o)) { o.forEach(kunjungi); return; }
    if (!o || typeof o !== 'object') return;
    let kom = null;
    for (const f of FIELD_NAMA) if (o[f] && (kom = cocokKomoditas(String(o[f])))) break;
    if (!kom) for (const v of Object.values(o)) if (typeof v === 'string' && (kom = cocokKomoditas(v))) break;
    if (kom) {
      // Pola 1: kolom bertanggal (grid PIHPS), mis. {"01/03/2025": "25.000"}
      let adaTgl = false;
      for (const [k, v] of Object.entries(o)) {
        const t = keIso(k);
        const h = angka(v);
        if (t && HARGA_MASUK_AKAL(h)) { hasil.push({ komoditas: kom, tanggal: t, harga: h }); adaTgl = true; }
      }
      if (!adaTgl) {
        // Pola 2: satu harga + (opsional) tanggal
        let h = null;
        for (const f of FIELD_HARGA) if (HARGA_MASUK_AKAL(angka(o[f]))) { h = angka(o[f]); break; }
        let t = tanggalDefault;
        for (const f of FIELD_TGL) if (keIso(String(o[f] ?? ''))) { t = keIso(String(o[f])); break; }
        if (h) hasil.push({ komoditas: kom, tanggal: t, harga: h });
      }
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') kunjungi(v);
  };
  kunjungi(data);
  return unik(hasil);
}

export function ekstrakHtml(html, tanggalDefault) {
  const $ = cheerio.load(html);
  const hasil = [];
  $('tr').each((_, tr) => {
    const sel = $(tr).find('td,th').map((__, td) => $(td).text().trim()).get();
    const kom = sel.map(cocokKomoditas).find(Boolean);
    if (!kom) return;
    const h = sel.map(angka).find(HARGA_MASUK_AKAL);
    if (h) hasil.push({ komoditas: kom, tanggal: tanggalDefault, harga: h });
  });
  return unik(hasil);
}

function unik(rows) {
  const m = new Map();
  for (const r of rows) m.set(`${r.komoditas}|${r.tanggal}`, r); // yang terakhir menang
  return [...m.values()];
}
