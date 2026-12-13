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
process.exit(0);
