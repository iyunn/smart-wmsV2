// Monitoring SO Toko (tahap 14c) — logika murni: laporan Oracle "MONITORING_OAT" (Opname Aktiva Tetap) per aset per toko.
// Satu file per jenis toko per bulan: …SOAS-DEC26FRC-SMG… (franchise) & …SOAS-DEC26REG-SMG… (reguler). Pemisah "|".
// Kolom: Nama SO | Kode Cabang | Kode Toko | Nama Toko | Kode AT | Deskripsi | Total Unit | Tanggal OAT | Jam Mulai OAT |
//   Jam Selesai OAT | Durasi Jam OAT | Qty Rusak OAT | Qty Hilang OAT | Qty Lebih OAT | Tanggal Verifikasi | Stiker Rusak |
//   Qty Rusak Verifikasi | Qty Hilang Verifikasi | Qty Lebih | Flag SO Mobile | Status Comparison SO
// Sumber SO: "SOAS" = SO oleh Area Supervisor; "SOIC" (nanti) = SO oleh departemen IC — bentuk datanya hampir sama.
// Qty Rusak / Hilang / Lebih OAT = diinput AS saat SO (keterangan user 30 Des).

export type SumberOat = "AS" | "IC";
export type JenisOat = "FRC" | "REG";

export interface AsetOat {
  kdtk: string; nama_toko: string; kode_at: string; deskripsi: string; total_unit: number;
  tanggal_oat: string | null; jam_mulai: string; jam_selesai: string; durasi: number | null;
  qty_rusak: number; qty_hilang: number; qty_lebih: number; tanggal_verifikasi: string | null; stiker_rusak: number;
  qty_rusak_ver: number; qty_hilang_ver: number; qty_lebih_ver: number; flag_mobile: string; status: string;
}
export interface HasilOat {
  nama_so: string; sumber: SumberOat | null; jenis: JenisOat | null; periode: string | null; cabang: string;
  aset: AsetOat[]; peringatan: string[];
}

export class OatError extends Error {}

const BULAN: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, MEI: 5, JUN: 6, JUL: 7, AUG: 8, AGU: 8, AGS: 8, SEP: 9, OCT: 10, OKT: 10, NOV: 11, DEC: 12, DES: 12 };
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** "SOAS-DEC26FRC-SMG" → { sumber: "AS", periode: "2026-12", jenis: "FRC" } */
export function bacaNamaSo(nama: string): { sumber: SumberOat | null; periode: string | null; jenis: JenisOat | null } {
  const m = nama.toUpperCase().match(/SO(AS|IC)[-_ ]?([A-Z]{3})(\d{2})\s*(FRC|REG)/);
  if (!m || !BULAN[m[2]]) return { sumber: null, periode: null, jenis: null };
  return { sumber: m[1] as SumberOat, periode: `20${m[3]}-${String(BULAN[m[2]]).padStart(2, "0")}`, jenis: m[4] as JenisOat };
}

/** "04-DEC-26" | "04-DEC-2026" | "2026-12-04" → "2026-12-04"; kosong / "-" / mustahil → null */
export function tanggalOat(v: string): string | null {
  const t = v.trim().toUpperCase();
  let y: number, mo: number, d: number;
  let m = t.match(/^(\d{1,2})-([A-Z]{3})-(\d{2}|\d{4})$/);
  if (m && BULAN[m[2]]) { d = +m[1]; mo = BULAN[m[2]]; y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; }
  else if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCDate() === d && dt.getUTCMonth() === mo - 1 ? `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
}

const angka = (v: string) => { const n = Number(v.trim()); return Number.isFinite(n) ? Math.trunc(n) : 0; };
const jam = (v: string) => (/^\d{1,2}:\d{2}(:\d{2})?$/.test(v.trim()) ? v.trim() : "");

const KOLOM = {
  nama_so: "nama so", cabang: "kode cabang", kdtk: "kode toko", nama_toko: "nama toko", kode_at: "kode at", deskripsi: "deskripsi",
  total_unit: "total unit", tanggal_oat: "tanggal oat", jam_mulai: "jam mulai oat", jam_selesai: "jam selesai oat", durasi: "durasi jam oat",
  qty_rusak: "qty rusak oat", qty_hilang: "qty hilang oat", qty_lebih: "qty lebih oat", tanggal_verifikasi: "tanggal verifikasi",
  stiker_rusak: "stiker rusak", qty_rusak_ver: "qty rusak verifikasi", qty_hilang_ver: "qty hilang verifikasi", qty_lebih_ver: "qty lebih",
  flag_mobile: "flag so mobile", status: "status comparison so",
} as const;
const WAJIB: (keyof typeof KOLOM)[] = ["kdtk", "kode_at", "tanggal_oat"];

/** Teks file (pemisah "|", atau "," / ";" / tab bila judulnya memakai itu) → aset. */
export function olahOat(teks: string): HasilOat {
  const baris = teks.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!baris.length) throw new OatError("File kosong.");
  const pemisah = ["|", "\t", ";", ","].find((p) => baris[0].split(p).length >= 5) ?? "|";
  const judul = baris[0].split(pemisah).map(norm);
  const idx = Object.fromEntries(Object.entries(KOLOM).map(([k, n]) => [k, judul.indexOf(n)])) as Record<keyof typeof KOLOM, number>;
  const hilang = WAJIB.filter((k) => idx[k] < 0).map((k) => KOLOM[k]);
  if (hilang.length) throw new OatError(`Bukan laporan MONITORING_OAT — kolom tidak ditemukan: ${hilang.join(", ")}.`);
  const ambil = (c: string[], k: keyof typeof KOLOM) => (idx[k] < 0 ? "" : (c[idx[k]] ?? "").trim());
  const aset: AsetOat[] = [];
  const namaSo = new Set<string>(), cabang = new Set<string>();
  let kodeSalah = 0;
  for (const l of baris.slice(1)) {
    const c = l.split(pemisah);
    const kdtk = ambil(c, "kdtk").toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(kdtk)) { kodeSalah++; continue; }
    if (ambil(c, "nama_so")) namaSo.add(ambil(c, "nama_so"));
    if (ambil(c, "cabang")) cabang.add(ambil(c, "cabang"));
    const dur = ambil(c, "durasi");
    aset.push({
      kdtk, nama_toko: ambil(c, "nama_toko"), kode_at: ambil(c, "kode_at"), deskripsi: ambil(c, "deskripsi"), total_unit: angka(ambil(c, "total_unit")),
      tanggal_oat: tanggalOat(ambil(c, "tanggal_oat")), jam_mulai: jam(ambil(c, "jam_mulai")), jam_selesai: jam(ambil(c, "jam_selesai")),
      durasi: /^\d+$/.test(dur) ? Number(dur) : null,
      qty_rusak: angka(ambil(c, "qty_rusak")), qty_hilang: angka(ambil(c, "qty_hilang")), qty_lebih: angka(ambil(c, "qty_lebih")),
      tanggal_verifikasi: tanggalOat(ambil(c, "tanggal_verifikasi")), stiker_rusak: angka(ambil(c, "stiker_rusak")),
      qty_rusak_ver: angka(ambil(c, "qty_rusak_ver")), qty_hilang_ver: angka(ambil(c, "qty_hilang_ver")), qty_lebih_ver: angka(ambil(c, "qty_lebih_ver")),
      flag_mobile: ambil(c, "flag_mobile").toUpperCase(), status: ambil(c, "status"),
    });
  }
  if (!aset.length) throw new OatError("Tidak ada baris aset yang terbaca.");
  const nama = [...namaSo][0] ?? "";
  const baca = bacaNamaSo(nama);
  const peringatan: string[] = [];
  if (namaSo.size > 1) peringatan.push(`File berisi lebih dari satu Nama SO: ${[...namaSo].join(", ")}.`);
  if (cabang.size > 1) peringatan.push(`File berisi lebih dari satu kode cabang: ${[...cabang].join(", ")}.`);
  if (kodeSalah) peringatan.push(`${kodeSalah} baris tanpa kode toko 4 karakter dilewati.`);
  let jenis = baca.jenis;
  if (!jenis) {
    const f = aset.filter((a) => a.kdtk[0] === "F").length;
    jenis = f > aset.length / 2 ? "FRC" : "REG";
    peringatan.push(`Jenis toko tidak terbaca dari Nama SO — ditebak ${jenis} dari kode toko.`);
  }
  return { nama_so: nama, sumber: baca.sumber, jenis, periode: baca.periode, cabang: [...cabang][0] ?? "", aset, peringatan };
}

export interface TokoOat {
  kdtk: string; nama_toko: string; jenis: JenisOat; aset: number; aset_oat: number; unit: number;
  tgl_awal: string | null; tgl_akhir: string | null; rusak: number; hilang: number; lebih: number; stiker_rusak: number;
  mobile: boolean; status: "sudah" | "sebagian" | "belum";
}

/** Per toko: sudah = semua aset ber-Tanggal OAT, sebagian = sebagian, belum = tidak ada (keputusan user 30 Des). */
export function ringkasPerToko(aset: (AsetOat & { jenis?: JenisOat })[], jenisBawaan: JenisOat): TokoOat[] {
  const m = new Map<string, TokoOat>();
  for (const a of aset) {
    let t = m.get(a.kdtk);
    if (!t) { t = { kdtk: a.kdtk, nama_toko: a.nama_toko, jenis: a.jenis ?? jenisBawaan, aset: 0, aset_oat: 0, unit: 0, tgl_awal: null, tgl_akhir: null, rusak: 0, hilang: 0, lebih: 0, stiker_rusak: 0, mobile: false, status: "belum" }; m.set(a.kdtk, t); }
    t.aset++; t.unit += a.total_unit; t.rusak += a.qty_rusak; t.hilang += a.qty_hilang; t.lebih += a.qty_lebih;
    if (a.stiker_rusak > 0) t.stiker_rusak++;
    if (a.flag_mobile === "Y") t.mobile = true;
    if (a.tanggal_oat) {
      t.aset_oat++;
      if (!t.tgl_awal || a.tanggal_oat < t.tgl_awal) t.tgl_awal = a.tanggal_oat;
      if (!t.tgl_akhir || a.tanggal_oat > t.tgl_akhir) t.tgl_akhir = a.tanggal_oat;
    }
  }
  for (const t of m.values()) t.status = t.aset_oat === 0 ? "belum" : t.aset_oat < t.aset ? "sebagian" : "sudah";
  return [...m.values()].sort((a, b) => a.kdtk.localeCompare(b.kdtk));
}
