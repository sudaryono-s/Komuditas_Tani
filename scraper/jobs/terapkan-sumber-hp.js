// Salin shared/sumber-hp.json ke Firestore config/sumberHp (dipakai aplikasi di HP).
import { readFileSync } from 'node:fs';
import { db } from '../lib/firestore.js';
const cfg = JSON.parse(readFileSync(new URL('../../shared/sumber-hp.json', import.meta.url), 'utf8'));
delete cfg._petunjuk;
await db.collection('config').doc('sumberHp').set(cfg);
console.log('config/sumberHp diperbarui, versi', cfg.versi, '| sumber aktif:', Object.entries(cfg.sumber).filter(([, s]) => s.aktif).map(([k]) => k).join(', ') || '-');
process.exit(0);
