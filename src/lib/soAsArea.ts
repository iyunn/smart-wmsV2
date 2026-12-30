// SO Aktiva AS (tahap 14b) — logika murni: membaca file "Pembagian Area Supervisor" (hasil meeting cabang, dibagikan ke
// semua departemen tiap bulan). Contoh: sheet "LIST DESEMBER" — judul di atas ("PERIODE : DESEMBER 2026"), sebuah angka
// jumlah toko aktif, baris judul kolom (NO · KODE · TOKO · LIST · KELAS · TGL BUKA · EMAIL · KEC · INS · SPV · INS · AM),
// lalu daftar toko; di bawahnya bagian TOKO TUTUP / TAKE OVER (kolom AS/AM berisi "TOKO TUTUP" / "TOKO TO").
// Tabel ringkasan AM di sisi kanan (berisi No. HP) TIDAK dibaca.
//
// Posisi baris & kolom tidak diandalkan: baris judul dicari (berisi KODE + SPV/AS + AM), kolom dari judulnya, status toko
// dibaca per baris dari isi kolom AS/AM & nama toko.
import { jenisToko, kodeToko, type JenisToko } from "./kodeToko";
import { parseNikNama, parsePeriode } from "./soAs";

export type StatusToko = "aktif" | "tutup" | "take_over";

export interface TokoArea {
  baris: number;            // nomor baris di sheet (1 = baris pertama)
  kdtk: string;
  jenis_toko: JenisToko;
  nama_toko: string;
  kelas: string;
  kecamatan: string;
  status: StatusToko;
  keterangan: string;       // mis. "FT64 TO FT3E", "TUTUP 10 OKT 18"
  as_ins: string; as_nik: string | null; as_nama: string;
  am_ins: string; am_nik: string | null; am_nama: string;
}

export interface HasilArea {
  periode: string | null;            // dari judul file ("PERIODE : DESEMBER 2026" → "2026-12")
  periode_teks: string;
  jumlah_di_file: number | null;     // angka jumlah toko aktif di atas tabel (pembanding)
  toko: TokoArea[];
  peringatan: string[];
}

const rapat = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const besar = (v: unknown) => rapat(v).toUpperCase();

export class AreaError extends Error {}

/** Baris judul: sel-selnya memuat KODE, (SPV | AS) dan AM. */
export function barisJudulArea(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const c = rows[i].map(besar);
    if (c.includes("KODE") && (c.includes("SPV") || c.includes("AS")) && c.includes("AM")) return i;
  }
  return -1;
}

export function olahArea(rows: unknown[][]): HasilArea {
  const iJudul = barisJudulArea(rows);
  if (iJudul < 0) throw new AreaError("Baris judul kolom tidak ditemukan — file harus memuat kolom KODE, SPV (atau AS) dan AM.");
  const judul = rows[iJudul].map(besar);
  const kol = (nama: string) => judul.indexOf(nama);                 // kemunculan pertama (tabel kiri)
  const cKode = kol("KODE"), cToko = kol("TOKO"), cKelas = kol("KELAS"), cKec = kol("KEC");
  const cAs = kol("SPV") >= 0 ? kol("SPV") : kol("AS"), cAm = kol("AM");
  const cAsIns = judul[cAs - 1] === "INS" ? cAs - 1 : -1, cAmIns = judul[cAm - 1] === "INS" ? cAm - 1 : -1;
  const cKet = kol("EMAIL");   // kolom EMAIL berisi keterangan take over ("FT64 TO FT3E") di bagian TAKE OVER

  // periode & angka jumlah toko di atas tabel
  let periode: string | null = null, periodeTeks = "", jumlah: number | null = null;
  for (const r of rows.slice(0, iJudul)) {
    for (const v of r) {
      const t = rapat(v);
      if (!periode && /periode/i.test(t)) { const p = parsePeriode(t.replace(/periode\s*:?/i, "Periode ")); if (p) { periode = p; periodeTeks = t; } }
      if (jumlah === null && /^\d{1,5}$/.test(t)) jumlah = Number(t);
    }
  }

  const ambil = (r: unknown[], c: number) => (c < 0 ? "" : rapat(r[c]));
  const toko: TokoArea[] = [];
  const peringatan: string[] = [];
  const kodeSalah: string[] = [];
  const dobel = new Map<string, number>();
  let bagian: StatusToko | null = null;   // penanda bagian ("TOKO TUTUP PERMANENT", "TOKO TAKE OVER") — cadangan
  for (let i = iJudul + 1; i < rows.length; i++) {
    const r = rows[i];
    const kodeMentah = ambil(r, cKode);
    if (!kodeMentah) {
      const teks = r.map(besar).join(" ");
      if (/TAKE\s*OVER/.test(teks)) bagian = "take_over";
      else if (/TOKO\s+TUTUP/.test(teks)) bagian = "tutup";
      continue;
    }
    const k = kodeToko(kodeMentah);
    if (!k) { if (/^[A-Z0-9]{3,6}$/i.test(kodeMentah)) kodeSalah.push(`${kodeMentah} (baris ${i + 1})`); continue; }
    const asTeks = ambil(r, cAs), amTeks = ambil(r, cAm), nama = ambil(r, cToko);
    const ket = ambil(r, cKet);
    let status: StatusToko = "aktif", keterangan = "";
    const tutupNama = nama.match(/\((TUTUP[^)]*)\)/i);
    if (/\bTOKO\s+TO\b/i.test(`${asTeks} ${amTeks}`) || /\bTO\b\s+[FT][A-Z0-9]{3}/i.test(ket)) { status = "take_over"; keterangan = /\bTO\b/i.test(ket) ? ket : ""; }
    else if (/TUTUP/i.test(`${asTeks} ${amTeks}`) || tutupNama) { status = "tutup"; keterangan = tutupNama ? tutupNama[1] : ""; }
    else if (bagian && !/^\d/.test(asTeks)) status = bagian;
    const as = status === "aktif" ? parseNikNama(asTeks) : { nik: null, nama: "" };
    const am = status === "aktif" ? parseNikNama(amTeks) : { nik: null, nama: "" };
    dobel.set(k, (dobel.get(k) ?? 0) + 1);
    toko.push({
      baris: i + 1, kdtk: k, jenis_toko: jenisToko(k)!, nama_toko: tutupNama ? nama.replace(tutupNama[0], "").trim() : nama,
      kelas: ambil(r, cKelas), kecamatan: ambil(r, cKec), status, keterangan,
      as_ins: status === "aktif" ? besar(ambil(r, cAsIns)) : "", as_nik: as.nik, as_nama: as.nama,
      am_ins: status === "aktif" ? besar(ambil(r, cAmIns)) : "", am_nik: am.nik, am_nama: am.nama,
    });
  }
  if (!toko.length) throw new AreaError("Tidak ada baris toko yang terbaca di bawah baris judul.");

  // baris terakhir menang untuk kode dobel
  const unik = new Map<string, TokoArea>();
  for (const t of toko) unik.set(t.kdtk, t);
  const aktif = [...unik.values()].filter((t) => t.status === "aktif");
  if (jumlah !== null && jumlah !== aktif.length) peringatan.push(`Angka jumlah toko di file ${jumlah}, yang terbaca aktif ${aktif.length}.`);
  const dob = [...dobel.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  if (dob.length) peringatan.push(`Kode toko muncul lebih dari sekali (baris terakhir dipakai): ${dob.slice(0, 10).join(", ")}${dob.length > 10 ? "…" : ""}`);
  if (kodeSalah.length) peringatan.push(`Kode toko tidak berpola F/T + 3 karakter, dilewati: ${kodeSalah.slice(0, 10).join(", ")}${kodeSalah.length > 10 ? "…" : ""}`);
  const tanpaAs = aktif.filter((t) => !t.as_nama).map((t) => t.kdtk);
  if (tanpaAs.length) peringatan.push(`Toko aktif tanpa AS: ${tanpaAs.slice(0, 10).join(", ")}${tanpaAs.length > 10 ? "…" : ""}`);
  const tanpaAm = aktif.filter((t) => !t.am_nama).map((t) => t.kdtk);
  if (tanpaAm.length) peringatan.push(`Toko aktif tanpa AM: ${tanpaAm.slice(0, 10).join(", ")}${tanpaAm.length > 10 ? "…" : ""}`);
  if (cAsIns < 0 || cAmIns < 0) peringatan.push("Kolom INS (inisial) di sebelah kiri SPV / AM tidak ditemukan — inisial dikosongkan.");

  return { periode, periode_teks: periodeTeks, jumlah_di_file: jumlah, toko: [...unik.values()], peringatan };
}

/** Ringkasan untuk pratinjau upload. */
export function ringkasArea(h: HasilArea) {
  const aktif = h.toko.filter((t) => t.status === "aktif");
  return {
    aktif: aktif.length, f: aktif.filter((t) => t.jenis_toko === "F").length, t: aktif.filter((t) => t.jenis_toko === "T").length,
    tutup: h.toko.filter((t) => t.status === "tutup").length, take_over: h.toko.filter((t) => t.status === "take_over").length,
    as: new Set(aktif.map((t) => t.as_nik ?? t.as_nama)).size, am: new Set(aktif.map((t) => t.am_nik ?? t.am_nama)).size,
  };
}
