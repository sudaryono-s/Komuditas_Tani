// Ambil data historis per bulan. Contoh: node jobs/backfill.js --mulai=2023-12-01 --selesai=2026-12-12 --sumber=pihps
import { ambil } from '../sources/umum.js';
import { ambilBps } from '../sources/bps.js';
import { simpanHarga, perbaruiTerbaru } from '../lib/simpan.js';
import { daftarSlot } from '../lib/aturan.js';
import { katalog, sumberConfig } from '../lib/katalog.js';
import { hariIni, daftarBulan, daftarHari, hariDalamBulan, tunda } from '../lib/tanggal.js';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] || d;
const mulai = arg('mulai', katalog.mulaiHistoris);
const selesai = arg('selesai', hariIni());
const filter = arg('sumber', '');
const paksa = process.argv.includes('--paksa'); // abaikan status aktif=false (untuk uji)

const seri = new Set();
let total = 0;

if (!filter || filter === 'bps') {
  const cfg = sumberConfig.sumber.bps;
  if (cfg.aktif || paksa) {
    for (let th = Number(mulai.slice(0, 4)); th <= Number(selesai.slice(0, 4)); th++) {
      for (const w of cfg.wilayah) {
        try { const b = await ambilBps({ wilayah: w, tahun: th }); (await simpanHarga(b)).forEach((s) => seri.add(s)); total += b.length; console.log(`bps ${w} ${th}: ${b.length}`); }
        catch (e) { console.log(`bps ${w} ${th}: GAGAL ${e.message}`); }
      }
    }
  }
}

if (paksa && filter) for (const s of Object.values(sumberConfig.sumber)) s.aktif = true;
for (const slot of daftarSlot(filter || undefined)) {
  const cfg = sumberConfig.sumber[slot.sumber];
  for (const ym of daftarBulan(mulai, selesai)) {
    const awal = ym + '-01' < mulai ? mulai : ym + '-01';
    const akhir = `${ym}-${hariDalamBulan(ym)}` > selesai ? selesai : `${ym}-${hariDalamBulan(ym)}`;
    let baris = [];
    try {
      if (cfg.urlRentang) {
        baris = await ambil(slot.sumber, { ...slot, mulai: awal, selesai: akhir });
      } else {
        for (const t of daftarHari(awal, akhir)) {
          try { baris.push(...(await ambil(slot.sumber, { ...slot, mulai: t, selesai: t }))); } catch { /* lewati hari kosong */ }
          await tunda(800);
        }
      }
      (await simpanHarga(baris)).forEach((s) => seri.add(s));
      total += baris.length;
      console.log(`${slot.sumber} ${slot.wilayah} ${slot.level} ${ym}: ${baris.length} baris`);
    } catch (e) {
      console.log(`${slot.sumber} ${slot.wilayah} ${slot.level} ${ym}: GAGAL ${e.message}`);
    }
    await tunda(1500);
  }
}
await perbaruiTerbaru([...seri], selesai);
console.log(`Backfill selesai: ${total} baris, ${seri.size} seri. Jalankan workflow Mingguan dengan opsi 'semua'.`);
process.exit(0);
