// Tahap 12a — CSV TEMPLATE_ASSIGNMENT Oracle (mutasi banyak kode aset sekaligus, tujuan berbeda-beda).
// Format dari contoh Fillian (TEMP_ASSIGNMENT_SMG_20261111.csv + "buat_claude.xlsx", 25 Des):
//   SERIAL_NUMBER,NEW_TOKO,NEW_DEPT,NEW_SUB_DEPT   — koma, tanpa kutip, tanpa BOM, CRLF, baris terakhir tanpa enter.
//   Default: NEW_TOKO "0000", NEW_DEPT "000000", NEW_SUB_DEPT "00000000".
//   Aturan: toko ATAU dept diisi salah satu, yang lain default (ke toko → dept default; ke dept → toko default).
//   NEW_SUB_DEPT = sub-coce (peruntukan khusus, mis. PCAFE / YCGOLD) atau default.
//   Contoh: ke CGA3 → 0000,CGA3,00000000 · ke toko TDKF → TDKF,000000,00000000 · ke TU46 sub PCAFE → TU46,000000,PCAFE.
// Nama file: TEMP_ASSIGNMENT_<cabang>_<YYYYMMDD>.csv — nama sama untuk semua file di hari yang sama; setiap upload
// diproses Oracle sebagai pengajuan mutasi baru (jadi item yang sama jangan diekspor dua kali). Murni supaya bisa diuji.

export const ORACLE_DEFAULT = { toko: "0000", dept: "000000", sub: "00000000" } as const;
export const ORACLE_HEADER = "SERIAL_NUMBER,NEW_TOKO,NEW_DEPT,NEW_SUB_DEPT";

/** Kode departemen yang sudah terbukti dari contoh Fillian (selain G + 3 angka, mis. G801). */
const DEPT_PASTI = new Set(["CGA1", "CGA2", "CGA3", "GA", "HRD"]);
/** Kode tujuan SmartWMS yang jelas departemen/non-toko tetapi kode dept Oracle-nya belum dipastikan → ditandai "cek". */
const DEPT_MUNGKIN = /^(EDP|AS|HO|ACL|VIRTUAL|AREA\d+|G\d{3}[A-Z]+|[A-Z]{2,3})$/;

export type JenisTujuanOracle = "toko" | "dept" | "?";
export interface PetaTujuan {
  jenis: JenisTujuanOracle;
  toko: string;
  dept: string;
  /** false = tebakan; user diminta memastikan */
  yakin: boolean;
  catatan: string;
}

const rapi = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

/** Kode tujuan SJ (atau tujuan WT untuk SJ TOKO TERLAMPIR) → NEW_TOKO / NEW_DEPT. */
export function petakanTujuan(kodeTujuan: string | null | undefined): PetaTujuan {
  const k = rapi(kodeTujuan);
  if (!k || k === "TOKO") {
    return { jenis: "?", toko: ORACLE_DEFAULT.toko, dept: ORACLE_DEFAULT.dept, yakin: false,
      catatan: k === "TOKO" ? "SJ TOKO TERLAMPIR — tujuan per item belum diisi (isi di Antrian SJ WT → Perlu tujuan)" : "Tujuan SJ kosong" };
  }
  if (DEPT_PASTI.has(k) || /^G\d{3}$/.test(k)) return { jenis: "dept", toko: ORACLE_DEFAULT.toko, dept: k, yakin: true, catatan: `Departemen ${k}` };
  if (/^[A-Z][A-Z0-9]{3}$/.test(k) && !DEPT_MUNGKIN.test(k)) return { jenis: "toko", toko: k, dept: ORACLE_DEFAULT.dept, yakin: true, catatan: `Toko ${k}` };
  if (k.length <= 6 && /^[A-Z0-9]+$/.test(k)) {
    return { jenis: "dept", toko: ORACLE_DEFAULT.toko, dept: k, yakin: false, catatan: `Dianggap departemen ${k} — pastikan kodenya sama di Oracle` };
  }
  return { jenis: "?", toko: ORACLE_DEFAULT.toko, dept: ORACLE_DEFAULT.dept, yakin: false, catatan: `Kode tujuan "${k}" tidak bisa dipetakan — isi toko / dept sendiri` };
}

/** Sub-coce DAT aset → NEW_SUB_DEPT (kosong / "0" / nol semua → default). */
export function subDeptDariDAT(subCoce: string | number | null | undefined): string {
  const s = rapi(String(subCoce ?? ""));
  return !s || /^0+$/.test(s) ? ORACLE_DEFAULT.sub : s;
}

export interface BarisAssignment { serial_number: string; new_toko: string; new_dept: string; new_sub_dept: string }

/** Validasi satu baris; mengembalikan pesan galat atau null. */
export function cekBaris(b: BarisAssignment): string | null {
  const sn = rapi(b.serial_number), toko = rapi(b.new_toko), dept = rapi(b.new_dept), sub = rapi(b.new_sub_dept);
  if (!/^[A-Z0-9]{3}\.\d{6}$/.test(sn)) return `Kode aset "${b.serial_number}" tidak sesuai format (mis. C06.049457).`;
  if (!/^[A-Z0-9]{4}$/.test(toko)) return `NEW_TOKO "${b.new_toko}" harus 4 huruf/angka (default 0000).`;
  if (!/^[A-Z0-9]{1,6}$/.test(dept)) return `NEW_DEPT "${b.new_dept}" harus 1–6 huruf/angka (default 000000).`;
  if (!/^[A-Z0-9]{1,10}$/.test(sub)) return `NEW_SUB_DEPT "${b.new_sub_dept}" harus 1–10 huruf/angka (default 00000000).`;
  const tokoIsi = toko !== ORACLE_DEFAULT.toko, deptIsi = dept !== ORACLE_DEFAULT.dept;
  if (tokoIsi === deptIsi) return tokoIsi ? "Toko dan dept terisi dua-duanya — salah satu harus default." : "Toko dan dept masih default — isi salah satu.";
  return null;
}

export const normalBaris = (b: BarisAssignment): BarisAssignment => ({
  serial_number: rapi(b.serial_number), new_toko: rapi(b.new_toko), new_dept: rapi(b.new_dept), new_sub_dept: rapi(b.new_sub_dept),
});

/** Isi CSV persis seperti contoh: header + baris, CRLF, tanpa enter di akhir. */
export function buatCSV(rows: BarisAssignment[]): string {
  return [ORACLE_HEADER, ...rows.map(normalBaris).map((r) => `${r.serial_number},${r.new_toko},${r.new_dept},${r.new_sub_dept}`)].join("\r\n");
}

/** Nama file sesuai tanggal WIB: TEMP_ASSIGNMENT_SMG_20261225.csv */
export function namaFileAssignment(waktu: Date, cabang = "SMG"): string {
  const wib = new Date(waktu.getTime() + 7 * 60 * 60 * 1000);
  const ymd = wib.toISOString().slice(0, 10).replace(/-/g, "");
  return `TEMP_ASSIGNMENT_${rapi(cabang) || "SMG"}_${ymd}.csv`;
}
