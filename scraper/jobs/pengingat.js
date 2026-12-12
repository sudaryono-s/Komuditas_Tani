// 16:00 WIB: ingatkan pengisi jika harga tengkulak hari ini belum diisi.
import { db } from '../lib/firestore.js';
import { kirim, PENGISI } from '../lib/notifikasi.js';
import { katalog } from '../lib/katalog.js';
import { hariIni } from '../lib/tanggal.js';

const tgl = hariIni();
const snap = await db.collection('entri').where('tanggal', '==', tgl).where('metode', '==', 'tengkulak').get();
const sudah = new Set(snap.docs.map((d) => d.data().tengkulak));
const belum = katalog.tengkulak.filter((t) => !sudah.has(t.id)).map((t) => t.id);
if (belum.length) await kirim(PENGISI, '🔔 Isi harga tengkulak', `Harga dari ${belum.join(', ')} hari ini belum diisi.`, { layar: 'input' });
else console.log('Semua tengkulak sudah diisi.');
process.exit(0);
