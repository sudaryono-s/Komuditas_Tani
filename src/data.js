// Akses data Firestore untuk aplikasi.
import { db, EMAIL_ADMIN } from './firebase.js';
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, serverTimestamp, arrayUnion,
} from 'firebase/firestore';
import katalog from '../shared/katalog.json';

export { katalog };
export const KOM = Object.fromEntries(katalog.komoditas.map((k) => [k.id, k]));
export const WIL = Object.fromEntries(katalog.wilayah.map((w) => [w.id, w]));
export const LEVEL = Object.fromEntries(katalog.level.map((l) => [l.id, l.nama]));
export const NAMA_SUMBER = { bapanas: 'Bapanas', pihps: 'PIHPS BI', siskaperbapo: 'Siskaperbapo', bps: 'BPS', desa: 'Rata-rata desa' };
export const SUMBER_WEB = ['bapanas', 'pihps', 'siskaperbapo'];

export const idSeri = (s, k, l, w) => `${s}~${k}~${l}~${w}`;
export const rupiah = (n) => (n == null ? '–' : 'Rp' + Math.round(n).toLocaleString('id-ID'));

// ---------- tanggal (WIB) ----------
export const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
export function tambahHari(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function mingguIso(iso) {
  const d = new Date(iso + 'T00:00:00Z'); const h = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - h);
  const a = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((d - a) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}

// Tulis tanpa menunggu server bila offline (data tetap antre dan terkirim saat online).
const tulis = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 4000))]);

// ---------- konfigurasi ----------
let cfgCache = null;
export async function bacaConfig(segarkan = false) {
  if (cfgCache && !segarkan) return cfgCache;
  let c = {};
  try { const s = await getDoc(doc(db, 'config', 'app')); c = s.exists() ? s.data() : {}; } catch { /* offline */ }
  cfgCache = {
    acuan: { ...katalog.acuan, ...(c.acuan || {}) },
    ambang: { ...katalog.ambang, ...(c.ambang || {}) },
    tengkulak: c.tengkulak || katalog.tengkulak,
  };
  cfgCache.tengkulak.forEach((t) => { NAMA_SUMBER[t.id] = t.nama; });
  return cfgCache;
}
export async function simpanConfig(perubahan) {
  await setDoc(doc(db, 'config', 'app'), perubahan, { merge: true });
  return bacaConfig(true);
}

// ---------- pengguna ----------
export async function muatProfil(user) {
  const email = (user.email || '').toLowerCase();
  const ref = doc(db, 'users', user.uid);
  const s = await getDoc(ref);
  if (s.exists()) return s.data();
  if (!user.emailVerified) return { role: 'belum_verifikasi' };
  if (email === EMAIL_ADMIN) {
    const p = { email, nama: 'Admin', role: 'admin', aktif: true, fcmTokens: [], dibuat: serverTimestamp() };
    await setDoc(ref, p); return p;
  }
  const u = await getDoc(doc(db, 'undangan', email));
  if (!u.exists()) return { role: 'belum_diundang' };
  const p = { email, nama: u.data().nama || email, role: u.data().role, aktif: true, fcmTokens: [], dibuat: serverTimestamp() };
  await setDoc(ref, p); return p;
}
export const simpanTokenPush = (uid, token) => updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) });
export async function daftarUser() {
  const [u, i] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'undangan'))]);
  return { users: u.docs.map((d) => ({ uid: d.id, ...d.data() })), undangan: i.docs.map((d) => ({ email: d.id, ...d.data() })) };
}
export const undang = (email, nama, role) => setDoc(doc(db, 'undangan', email.toLowerCase().trim()), { nama, role, dibuat: serverTimestamp() });
export const hapusUndangan = (email) => deleteDoc(doc(db, 'undangan', email));
export const ubahUser = (uid, data) => updateDoc(doc(db, 'users', uid), data);

// ---------- baca harga ----------
export async function terbaru(filter) {
  const syarat = Object.entries(filter).map(([k, v]) => where(k, '==', v));
  const s = await getDocs(query(collection(db, 'terbaru'), ...syarat));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Dokumen harga bulanan untuk satu komoditas di beberapa wilayah sejak bulan tertentu.
export async function hargaBulanan(komoditas, wilayahList, mulaiBulan) {
  const hasil = [];
  for (let i = 0; i < wilayahList.length; i += 10) {
    const s = await getDocs(query(collection(db, 'harga'),
      where('komoditas', '==', komoditas), where('wilayah', 'in', wilayahList.slice(i, i + 10)), where('bulan', '>=', mulaiBulan)));
    hasil.push(...s.docs.map((d) => d.data()));
  }
  return hasil;
}
export async function hargaMingguan(komoditas, wilayahList, mulaiTahun) {
  const hasil = [];
  for (let i = 0; i < wilayahList.length; i += 10) {
    const s = await getDocs(query(collection(db, 'mingguan'),
      where('komoditas', '==', komoditas), where('wilayah', 'in', wilayahList.slice(i, i + 10)), where('tahun', '>=', mulaiTahun)));
    hasil.push(...s.docs.map((d) => d.data()));
  }
  return hasil;
}
export async function statusHari(tgl) {
  try { const s = await getDoc(doc(db, 'status', tgl)); return s.exists() ? s.data() : {}; } catch { return {}; }
}

// ---------- tulis harga ----------
async function tulisHarga({ sumber, komoditas, level, wilayah, tanggal, harga, metode }) {
  const bulan = tanggal.slice(0, 7);
  const id = `${idSeri(sumber, komoditas, level, wilayah)}~${bulan}`;
  await tulis(setDoc(doc(db, 'harga', id), { sumber, komoditas, level, wilayah, bulan, h: { [tanggal]: Math.round(harga) }, m: { [tanggal]: metode } }, { merge: true }));
}

async function bacaBulan(seri, ym, cache) {
  const id = `${seri}~${ym}`;
  if (!cache.has(id)) {
    try { const s = await getDoc(doc(db, 'harga', id)); cache.set(id, s.exists() ? s.data() : { h: {} }); } catch { cache.set(id, { h: {} }); }
  }
  return cache.get(id);
}

// Hitung ulang ringkasan 'terbaru' satu seri dari data 2 bulan terakhir.
async function hitungTerbaru(seri) {
  const cache = new Map();
  const kini = hariIni();
  const h = {}; const m = {};
  for (const ym of [tambahHari(kini.slice(0, 8) + '01', -1).slice(0, 7), kini.slice(0, 7)]) {
    const d = await bacaBulan(seri, ym, cache);
    Object.assign(h, d.h || {}); Object.assign(m, d.m || {});
  }
  const tgl = Object.keys(h).filter((t) => t <= kini).sort();
  if (!tgl.length) return;
  const t = tgl[tgl.length - 1];
  const sebelum = (batas) => { const x = tgl.filter((d) => d <= batas); return x.length ? h[x[x.length - 1]] : null; };
  const kemarin = tgl.length > 1 ? h[tgl[tgl.length - 2]] : null;
  const mingguLalu = sebelum(tambahHari(t, -7));
  const persen = (a, b) => (a && b ? Math.round(((a - b) / b) * 1000) / 10 : null);
  const [sumber, komoditas, level, wilayah] = seri.split('~');
  await tulis(setDoc(doc(db, 'terbaru', seri), {
    sumber, komoditas, level, wilayah, tanggal: t, harga: h[t], metode: m[t] || 'auto',
    hargaKemarin: kemarin, chgHari: persen(h[t], kemarin), hargaMingguLalu: mingguLalu, chgMinggu: persen(h[t], mingguLalu),
  }));
}

// Input harga tengkulak: simpan entri, seri tengkulak, rata-rata desa, dan ringkasan.
export async function simpanTengkulak(e, user) {
  await tulis(addDoc(collection(db, 'entri'), { ...e, metode: 'tengkulak', uid: user.uid, oleh: user.email, dibuat: serverTimestamp() }));
  const w = katalog.desa.id;
  await tulisHarga({ sumber: e.tengkulak, komoditas: e.komoditas, level: 'tengkulak', wilayah: w, tanggal: e.tanggal, harga: e.harga, metode: 'tengkulak' });
  // rata-rata desa dari semua tengkulak pada tanggal itu
  const cfg = await bacaConfig();
  const cache = new Map(); const nilai = [];
  for (const t of cfg.tengkulak) {
    const d = await bacaBulan(idSeri(t.id, e.komoditas, 'tengkulak', w), e.tanggal.slice(0, 7), cache);
    const v = t.id === e.tengkulak ? e.harga : d.h?.[e.tanggal];
    if (v) nilai.push(v);
  }
  const rata = nilai.reduce((a, b) => a + b, 0) / nilai.length;
  await tulisHarga({ sumber: 'desa', komoditas: e.komoditas, level: 'tengkulak', wilayah: w, tanggal: e.tanggal, harga: rata, metode: 'tengkulak' });
  await hitungTerbaru(idSeri(e.tengkulak, e.komoditas, 'tengkulak', w));
  await hitungTerbaru(idSeri('desa', e.komoditas, 'tengkulak', w));
}

// Data otomatis yang diambil lewat HP (Bapanas/Siskaperbapo).
export async function simpanOtomatisHp(b) {
  await tulisHarga({ ...b, metode: 'auto' });
  await hitungTerbaru(idSeri(b.sumber, b.komoditas, b.level, b.wilayah));
}

// Input manual pengganti saat data otomatis gagal.
export async function simpanManual({ sumber, wilayah, level, tanggal, harga }, user) {
  for (const [komoditas, nilai] of Object.entries(harga)) {
    if (!nilai) continue;
    await tulis(addDoc(collection(db, 'entri'), { metode: 'manual', sumber, wilayah, level, tanggal, komoditas, harga: nilai, uid: user.uid, oleh: user.email, dibuat: serverTimestamp() }));
    await tulisHarga({ sumber, komoditas, level, wilayah, tanggal, harga: nilai, metode: 'manual' });
    await hitungTerbaru(idSeri(sumber, komoditas, level, wilayah));
  }
  await tulis(setDoc(doc(db, 'status', tanggal), { [`${sumber}~${wilayah}~${level}`]: 'DIISI_MANUAL' }, { merge: true }));
}

export async function entriTerakhir(n = 20) {
  const s = await getDocs(query(collection(db, 'entri'), where('tanggal', '>=', tambahHari(hariIni(), -7))));
  return s.docs.map((d) => d.data()).sort((a, b) => (b.tanggal + (b.dibuat?.seconds || 0)).localeCompare(a.tanggal + (a.dibuat?.seconds || 0))).slice(0, n);
}
