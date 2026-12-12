// Utilitas tanggal, semua dalam zona WIB (Asia/Jakarta).
const TZ = 'Asia/Jakarta';

export function hariIni() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
}

export function tambahHari(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function keDMY(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function bulanDari(iso) { return iso.slice(0, 7); }

export function hariDalamBulan(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function daftarBulan(mulaiIso, selesaiIso) {
  const out = [];
  let [y, m] = mulaiIso.slice(0, 7).split('-').map(Number);
  const [ys, ms] = selesaiIso.slice(0, 7).split('-').map(Number);
  while (y < ys || (y === ys && m <= ms)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

export function daftarHari(mulaiIso, selesaiIso) {
  const out = [];
  for (let d = mulaiIso; d <= selesaiIso; d = tambahHari(d, 1)) out.push(d);
  return out;
}

// Minggu ISO: "2025-W07"
export function mingguIso(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  const hari = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - hari);
  const awalTahun = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const no = Math.ceil(((d - awalTahun) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(no).padStart(2, '0')}`;
}

export function hariDalamMinggu(iso) { return new Date(iso + 'T00:00:00Z').getUTCDay() || 7; } // 1=Senin

export const tunda = (ms) => new Promise((r) => setTimeout(r, ms));
