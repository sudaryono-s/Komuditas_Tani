import { db } from './firestore.js';
import { katalog, sumberConfig } from './katalog.js';

export async function bacaConfig() {
  const s = await db.collection('config').doc('app').get();
  const c = s.exists ? s.data() : {};
  return { acuan: { ...katalog.acuan, ...(c.acuan || {}) }, ambang: { ...katalog.ambang, ...(c.ambang || {}) } };
}

// Daftar slot (sumber × wilayah × level) dari sumber web yang aktif
export function daftarSlot(filterSumber) {
  const out = [];
  for (const [id, cfg] of Object.entries(sumberConfig.sumber)) {
    if (!cfg.aktif || cfg.format === 'bps') continue;
    if (filterSumber && filterSumber !== id) continue;
    for (const wilayah of cfg.wilayah) for (const level of Object.keys(cfg.level)) {
      const kab = cfg.kodeWilayah?.[wilayah]?.kab;
      if (kab && typeof kab === 'object' && !kab[level]) continue; // wilayah tidak tersedia di level ini
      out.push({ sumber: id, wilayah, level });
    }
  }
  return out;
}
export const kunciSlot = (s) => `${s.sumber}~${s.wilayah}~${s.level}`;
