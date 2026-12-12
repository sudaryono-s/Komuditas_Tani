import { db } from './firestore.js';
import { idSeri, idDokBulan } from './katalog.js';
import { bulanDari, tambahHari } from './tanggal.js';

// Simpan baris harga ke dokumen bulanan: harga/{seri~YYYY-MM} { h: {tgl: harga}, m: {tgl: metode} }
// Data otomatis menimpa data manual pengganti (riwayat manual tetap ada di koleksi 'entri').
export async function simpanHarga(baris, metode = 'auto') {
  const grup = new Map();
  for (const b of baris) {
    const seri = idSeri(b);
    const id = idDokBulan(seri, bulanDari(b.tanggal));
    if (!grup.has(id)) grup.set(id, { sumber: b.sumber, komoditas: b.komoditas, level: b.level, wilayah: b.wilayah, bulan: bulanDari(b.tanggal), h: {}, m: {} });
    const g = grup.get(id);
    g.h[b.tanggal] = Math.round(b.harga);
    g.m[b.tanggal] = metode;
  }
  let batch = db.batch(); let n = 0;
  for (const [id, data] of grup) {
    batch.set(db.collection('harga').doc(id), data, { merge: true });
    if (++n % 400 === 0) { await batch.commit(); batch = db.batch(); }
  }
  await batch.commit();
  return [...new Set(baris.map(idSeri))];
}

async function bacaBulan(seri, ym, cache) {
  const id = idDokBulan(seri, ym);
  if (!cache.has(id)) {
    const s = await db.collection('harga').doc(id).get();
    cache.set(id, s.exists ? s.data() : { h: {}, m: {} });
  }
  return cache.get(id);
}

async function hargaPada(seri, tgl, cache, mundurMaks = 0) {
  for (let i = 0; i <= mundurMaks; i++) {
    const t = tambahHari(tgl, -i);
    const d = await bacaBulan(seri, bulanDari(t), cache);
    if (d.h?.[t] != null) return { tanggal: t, harga: d.h[t], metode: d.m?.[t] || 'auto' };
  }
  return null;
}

// Perbarui koleksi 'terbaru' untuk seri-seri tertentu. Kembalikan daftar perubahan.
export async function perbaruiTerbaru(daftarSeri, acuanTanggal) {
  const cache = new Map();
  const hasil = [];
  for (const seri of daftarSeri) {
    const [sumber, komoditas, level, wilayah] = seri.split('~');
    const kini = await hargaPada(seri, acuanTanggal, cache, 10);
    if (!kini) continue;
    const kemarin = await hargaPada(seri, tambahHari(kini.tanggal, -1), cache, 5);
    const mingguLalu = await hargaPada(seri, tambahHari(kini.tanggal, -7), cache, 3);
    const persen = (a, b) => (a && b ? Math.round(((a - b) / b) * 1000) / 10 : null);
    const doc = {
      sumber, komoditas, level, wilayah, tanggal: kini.tanggal, harga: kini.harga, metode: kini.metode,
      hargaKemarin: kemarin?.harga ?? null, chgHari: persen(kini.harga, kemarin?.harga),
      hargaMingguLalu: mingguLalu?.harga ?? null, chgMinggu: persen(kini.harga, mingguLalu?.harga),
    };
    await db.collection('terbaru').doc(seri).set(doc);
    hasil.push(doc);
  }
  return hasil;
}

export async function setStatus(tanggal, slot, status) {
  await db.collection('status').doc(tanggal).set({ [slot]: status }, { merge: true });
}
export async function bacaStatus(tanggal) {
  const s = await db.collection('status').doc(tanggal).get();
  return s.exists ? s.data() : {};
}
