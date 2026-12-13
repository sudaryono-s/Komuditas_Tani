// Pengambilan data LEWAT HP (memakai internet Indonesia milik pengguna).
// Konfigurasi dibaca dari Firestore config/sumberHp (disalin dari shared/sumber-hp.json).
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { doc, getDoc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase.js';
import * as D from './data.js';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36';
export const bisaDariHp = () => Capacitor.isNativePlatform();

async function http(url, { metode = 'GET', body, headers = {} } = {}) {
  const h = { 'User-Agent': UA, Accept: 'application/json, text/html, */*', ...headers };
  if (body) h['Content-Type'] = 'application/x-www-form-urlencoded';
  const r = await CapacitorHttp.request({ url, method: metode, headers: h, data: body, responseType: 'text', connectTimeout: 30000, readTimeout: 30000 });
  const teks = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  const ct = r.headers?.['Content-Type'] || r.headers?.['content-type'] || '';
  return { status: r.status, ct, teks };
}

export async function bacaKonfigurasi() {
  const s = await getDoc(doc(db, 'config', 'sumberHp'));
  return s.exists() ? s.data() : null;
}

// ---------- UJI SUMBER (Admin) ----------
const cocok = (teks, pola) => { try { return [...new Set(teks.match(new RegExp(pola, 'g')) || [])].slice(0, 60); } catch { return []; } };
const absolut = (src, dasar) => { try { return new URL(src.replace(/^src="|"$/g, ''), dasar).href; } catch { return null; } };

export async function ujiSumber(user, lapor = () => {}) {
  const cfg = await bacaKonfigurasi();
  if (!cfg) throw new Error('Konfigurasi sumberHp belum ada di database');
  const hasil = [];
  for (const u of cfg.uji || []) {
    lapor(`Menguji ${u.id}…`);
    const item = { id: u.id, url: u.url };
    try {
      const r = await http(u.url, { metode: u.metode, body: u.body, headers: u.headers });
      Object.assign(item, { status: r.status, ct: r.ct, panjang: r.teks.length, cuplikan: r.teks.slice(0, 2500) });
      item.temuan = Object.fromEntries((u.cari || []).map((p, i) => [`pola${i}`, cocok(r.teks, p)]));
      if (u.ikutiJs) {
        const js = cocok(r.teks, 'src="[^"]+\\.js[^"]*"').map((s) => absolut(s, u.url)).filter(Boolean).slice(0, 15);
        item.js = [];
        for (const j of js) {
          try {
            const rj = await http(j);
            item.js.push({ url: j, status: rj.status, panjang: rj.teks.length, temuan: (u.cariJs || []).flatMap((p) => cocok(rj.teks, p)).slice(0, 80) });
          } catch (e) { item.js.push({ url: j, galat: String(e.message || e) }); }
        }
      }
    } catch (e) { item.galat = String(e.message || e); }
    hasil.push(item);
  }
  await addDoc(collection(db, 'diagnosa'), { oleh: user.email, waktu: serverTimestamp(), hasil });
  return hasil;
}

// ---------- PENGURAI (versi browser) ----------
const daftarAlias = D.katalog.komoditas.flatMap((k) => k.alias.map((a) => ({ id: k.id, a: a.toLowerCase() }))).sort((x, y) => y.a.length - x.a.length);
function komoditasDari(t) {
  if (typeof t !== 'string') return null;
  const s = ` ${t.toLowerCase().replace(/\s+/g, ' ')} `;
  for (const { id, a } of daftarAlias) if (a.length <= 3 ? new RegExp(`\\b${a}\\b`).test(s) : s.includes(a)) return id;
  return null;
}
function angka(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return null;
  const s = v.replace(/rp/gi, '').replace(/\s/g, '');
  if (!/\d/.test(s)) return null;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  const n = Number(s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}
const wajar = (n) => n != null && n >= 1000 && n <= 500000;
function keIso(t) {
  if (typeof t !== 'string') return null;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}
export function ekstrakJson(data, tglDefault) {
  const out = new Map();
  const jalan = (o) => {
    if (Array.isArray(o)) return o.forEach(jalan);
    if (!o || typeof o !== 'object') return;
    let kom = null;
    for (const v of Object.values(o)) if (typeof v === 'string' && (kom = komoditasDari(v))) break;
    if (kom) {
      let ada = false;
      for (const [k, v] of Object.entries(o)) { const t = keIso(k); const h = angka(v); if (t && wajar(h)) { out.set(`${kom}|${t}`, { komoditas: kom, tanggal: t, harga: h }); ada = true; } }
      if (!ada) {
        const h = ['harga', 'price', 'today', 'nilai', 'value', 'rata_rata', 'average', 'geomean'].map((f) => angka(o[f])).find(wajar);
        const t = ['date', 'tanggal', 'period_date'].map((f) => keIso(String(o[f] ?? ''))).find(Boolean) || tglDefault;
        if (h) out.set(`${kom}|${t}`, { komoditas: kom, tanggal: t, harga: h });
      }
    }
    Object.values(o).forEach((v) => v && typeof v === 'object' && jalan(v));
  };
  jalan(data);
  return [...out.values()];
}
export function ekstrakHtml(html, tgl, kolom) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const out = new Map();
  d.querySelectorAll('tr').forEach((tr) => {
    const sel = [...tr.querySelectorAll('td,th')].map((x) => x.textContent.trim());
    const kom = sel.map(komoditasDari).find(Boolean);
    const h = kolom ? angka(tr.querySelector(kolom)?.textContent.trim() ?? '') : sel.map(angka).find(wajar);
    if (kom && wajar(h) && !out.has(kom)) out.set(kom, { komoditas: kom, tanggal: tgl, harga: h });
  });
  return [...out.values()];
}

// ---------- SINKRON HARIAN DARI HP ----------
const isi = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(v[k] ?? ''));
const dmy = (iso) => iso.split('-').reverse().join('/');

export async function sinkronHp(user, { paksa = false, lapor = () => {} } = {}) {
  const cfg = await bacaKonfigurasi();
  const tgl = D.hariIni();
  const ringkas = [];
  for (const [id, s] of Object.entries(cfg?.sumber || {})) {
    if (!s.aktif || !s.url) continue;
    const ref = doc(db, 'sinkron', id);
    const lalu = (await getDoc(ref)).data();
    if (!paksa && lalu?.tanggal === tgl && lalu?.berhasil) continue;
    let total = 0; const galat = [];
    for (const w of s.wilayah) for (const level of Object.keys(s.level)) {
      const k = s.kodeWilayah?.[w] || {};
      const kab = typeof k.kab === 'object' ? k.kab?.[level] : k.kab;
      if (typeof k.kab === 'object' && !kab) continue;
      lapor(`${s.nama}: ${w} ${level}…`);
      const v = { ...k, kab, level: s.level[level], tgl, tglDMY: dmy(tgl) };
      try {
        const r = await http(isi(s.url, v), { metode: s.metode, body: s.body ? isi(s.body, v) : undefined, headers: s.headers });
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        const baris = s.format === 'html' ? ekstrakHtml(r.teks, tgl, s.kolomHarga) : ekstrakJson(JSON.parse(r.teks), tgl);
        for (const b of baris.filter((x) => x.tanggal === tgl)) {
          await D.simpanOtomatisHp({ sumber: id, komoditas: b.komoditas, level, wilayah: w, tanggal: tgl, harga: b.harga });
          total++;
        }
      } catch (e) { galat.push(`${w}/${level}: ${e.message || e}`); }
    }
    await setDoc(ref, { tanggal: tgl, berhasil: total > 0, jumlah: total, galat: galat.slice(0, 20), oleh: user.email, waktu: serverTimestamp() });
    ringkas.push(`${s.nama}: ${total} harga${galat.length ? `, ${galat.length} gagal` : ''}`);
  }
  return ringkas;
}
