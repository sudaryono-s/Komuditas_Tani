// Pengambilan harian. Putaran 1 (10:00 WIB) & putaran 2 (15:00 WIB).
// Setelah putaran 2, slot yang masih gagal ditandai MENUNGGU_MANUAL.
import { ambil } from '../sources/umum.js';
import { simpanHarga, perbaruiTerbaru, setStatus, bacaStatus } from '../lib/simpan.js';
import { daftarSlot, kunciSlot, bacaConfig } from '../lib/aturan.js';
import { kirim, SEMUA, PENGISI } from '../lib/notifikasi.js';
import { namaKomoditas, namaWilayah } from '../lib/katalog.js';
import { hariIni, tunda } from '../lib/tanggal.js';

const putaran = Number(process.argv.find((a) => a.startsWith('--putaran='))?.split('=')[1] || 1);
const tgl = process.argv.find((a) => a.startsWith('--tanggal='))?.split('=')[1] || hariIni();

const status = await bacaStatus(tgl);
const seriDiubah = new Set();
const gagal = [];

for (const slot of daftarSlot()) {
  const k = kunciSlot(slot);
  if (status[k] === 'OK' || status[k] === 'DIISI_MANUAL') continue;
  try {
    const baris = await ambil(slot.sumber, { ...slot, mulai: tgl, selesai: tgl });
    if (!baris.length) throw new Error('data kosong');
    (await simpanHarga(baris)).forEach((s) => seriDiubah.add(s));
    await setStatus(tgl, k, 'OK');
    console.log(`OK    ${k}: ${baris.length} baris`);
  } catch (e) {
    const st = putaran >= 2 ? 'MENUNGGU_MANUAL' : 'GAGAL';
    await setStatus(tgl, k, st);
    gagal.push(slot);
    console.log(`${st} ${k}: ${e.message}`);
  }
  await tunda(1500); // sopan terhadap server sumber
}

const perubahan = await perbaruiTerbaru([...seriDiubah], tgl);
const { ambang, acuan } = await bacaConfig();

// Peringatan lonjakan dan acuan HPP/HAP
const peringatan = [];
for (const p of perubahan) {
  if (p.tanggal !== tgl) continue;
  const nm = `${namaKomoditas[p.komoditas]} ${namaWilayah[p.wilayah]}`;
  if (p.chgHari != null && Math.abs(p.chgHari) >= ambang.harianPersen) peringatan.push(`${nm} ${p.chgHari > 0 ? 'naik' : 'turun'} ${Math.abs(p.chgHari)}% hari ini`);
  const a = acuan[p.komoditas];
  if (a && a.level === p.level) {
    if (a.jenis === 'HPP' && p.harga < a.harga) peringatan.push(`${nm} Rp${p.harga.toLocaleString('id-ID')} di bawah HPP`);
    if (a.jenis === 'HAP' && p.harga > a.harga) peringatan.push(`${nm} Rp${p.harga.toLocaleString('id-ID')} di atas HAP`);
  }
}
if (peringatan.length) await kirim(SEMUA, '⚠️ Peringatan harga', peringatan.slice(0, 5).join('; '), { layar: 'beranda' });

if (putaran === 1 && perubahan.length) {
  const nganjuk = perubahan.filter((p) => p.wilayah === 'nganjuk' && p.tanggal === tgl).slice(0, 4)
    .map((p) => `${namaKomoditas[p.komoditas]} Rp${p.harga.toLocaleString('id-ID')}`);
  await kirim(SEMUA, `Harga hari ini (${tgl})`, nganjuk.length ? `Nganjuk: ${nganjuk.join(', ')}` : `${perubahan.length} harga diperbarui`, { layar: 'beranda' });
}
if (putaran >= 2 && gagal.length) {
  await kirim(PENGISI, '✍️ Perlu diisi manual', `${gagal.length} data gagal diambil otomatis hari ini. Buka menu "Perlu Diisi".`, { layar: 'perlu' });
}
console.log(`Selesai. Diperbarui ${perubahan.length} seri, gagal ${gagal.length} slot.`);
process.exit(0);
