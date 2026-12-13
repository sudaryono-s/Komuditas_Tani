// Tampilkan hasil "Uji Sumber" terbaru yang dikirim dari HP Admin.
import { db } from '../lib/firestore.js';
const n = Number(process.argv.find((a) => a.startsWith('--n='))?.split('=')[1] || 1);
const snap = await db.collection('diagnosa').orderBy('waktu', 'desc').limit(n).get();
if (snap.empty) console.log('Belum ada hasil uji.');
for (const d of snap.docs) {
  const x = d.data();
  console.log(`\n######## ${d.id} | ${x.waktu?.toDate?.().toISOString()}`);
  for (const h of x.hasil || []) {
    console.log(`\n==== ${h.id} | ${h.url}\nstatus ${h.status ?? '-'} | ${h.ct ?? ''} | ${h.panjang ?? 0} karakter ${h.galat ? '| GALAT ' + h.galat : ''}`);
    for (const [k, v] of Object.entries(h.temuan || {})) console.log(`  ${k}:`, v.join('\n    '));
    if (h.cuplikan) console.log('  cuplikan:', h.cuplikan.replace(/\s+/g, ' ').slice(0, 2500));
    for (const j of h.js || []) console.log(`  JS ${j.url} | ${j.status ?? ''} ${j.panjang ?? ''} ${j.galat ?? ''}\n    ${(j.temuan || []).join('\n    ')}`);
  }
}
// Status sinkron dari HP + harga terbaru yang masuk lewat HP
for (const d of (await db.collection('sinkron').get()).docs) {
  const x = d.data();
  console.log(`\n######## SINKRON ${d.id} | ${x.tanggal} | berhasil=${x.berhasil} | jumlah=${x.jumlah}\n  galat: ${(x.galat || []).join('\n         ')}`);
  const t = await db.collection('terbaru').where('sumber', '==', d.id).get();
  for (const r of t.docs) { const v = r.data(); console.log(`  ${r.id} = ${v.harga} (${v.tanggal})`); }
}
process.exit(0);
