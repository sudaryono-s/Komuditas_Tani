// Hitung rata-rata mingguan (minggu ISO, Senin–Minggu) dari dokumen harga bulanan.
// --semua : hitung ulang seluruh riwayat. Default: 2 bulan terakhir.
import { db } from '../lib/firestore.js';
import { kirim, SEMUA } from '../lib/notifikasi.js';
import { namaKomoditas } from '../lib/katalog.js';
import { hariIni, mingguIso, tambahHari, bulanDari, hariDalamMinggu } from '../lib/tanggal.js';

const semua = process.argv.includes('--semua');
const kirimRingkasan = process.argv.includes('--notif');
const batasBulan = bulanDari(tambahHari(hariIni(), -62));

let q = db.collection('harga');
if (!semua) q = q.where('bulan', '>=', batasBulan);
const snap = await q.get();

// seri -> minggu -> [harga]
const kumpul = new Map();
for (const d of snap.docs) {
  const x = d.data();
  const seri = `${x.sumber}~${x.komoditas}~${x.level}~${x.wilayah}`;
  if (!kumpul.has(seri)) kumpul.set(seri, new Map());
  for (const [t, h] of Object.entries(x.h || {})) {
    const w = mingguIso(t);
    const m = kumpul.get(seri);
    if (!m.has(w)) m.set(w, []);
    m.get(w).push(h);
  }
}

let batch = db.batch(); let n = 0;
const ringkasan = [];
for (const [seri, minggu] of kumpul) {
  const perTahun = new Map();
  const urut = [...minggu.keys()].sort();
  urut.forEach((w, i) => {
    const arr = minggu.get(w);
    const a = Math.round(arr.reduce((s, v) => s + v, 0) / arr.length);
    const prev = i > 0 ? minggu.get(urut[i - 1]) : null;
    const ap = prev ? prev.reduce((s, v) => s + v, 0) / prev.length : null;
    const th = w.slice(0, 4);
    if (!perTahun.has(th)) perTahun.set(th, {});
    perTahun.get(th)[w] = { a, mn: Math.min(...arr), mx: Math.max(...arr), n: arr.length, chg: ap ? Math.round(((a - ap) / ap) * 1000) / 10 : null };
  });
  const [sumber, komoditas, level, wilayah] = seri.split('~');
  for (const [th, w] of perTahun) {
    batch.set(db.collection('mingguan').doc(`${seri}~${th}`), { sumber, komoditas, level, wilayah, tahun: th, w }, { merge: true });
    if (++n % 400 === 0) { await batch.commit(); batch = db.batch(); }
  }
  // ringkasan minggu lalu untuk Nganjuk & desa
  const mLalu = mingguIso(tambahHari(hariIni(), -hariDalamMinggu(hariIni())));
  const mm = perTahun.get(mLalu.slice(0, 4))?.[mLalu];
  if (mm && ['nganjuk', 'mlorah'].includes(wilayah) && mm.chg != null) ringkasan.push(`${namaKomoditas[komoditas]} ${wilayah === 'mlorah' ? '(desa ' + sumber + ')' : ''} ${mm.chg > 0 ? '+' : ''}${mm.chg}%`);
}
await batch.commit();
console.log(`Mingguan diperbarui: ${kumpul.size} seri, ${n} dokumen.`);
if (kirimRingkasan && ringkasan.length) await kirim(SEMUA, '📊 Ringkasan mingguan', ringkasan.slice(0, 6).join(', '), { layar: 'tren' });
process.exit(0);
