import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
export const katalog = JSON.parse(readFileSync(path.join(dir, '../../shared/katalog.json'), 'utf8'));
export const sumberConfig = JSON.parse(readFileSync(path.join(dir, '../sumber.config.json'), 'utf8'));

export const namaKomoditas = Object.fromEntries(katalog.komoditas.map((k) => [k.id, k.nama]));
export const namaWilayah = Object.fromEntries(katalog.wilayah.map((w) => [w.id, w.nama]));

export const idSeri = (r) => `${r.sumber}~${r.komoditas}~${r.level}~${r.wilayah}`;
export const idDokBulan = (seri, ym) => `${seri}~${ym}`;
