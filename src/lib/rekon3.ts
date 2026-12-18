// Rekonsiliasi 3 arah (ROADMAP 10e): DAT (Oracle) × LPP (Web Tracking) × Data Fisik, per kode aset.
// DAT & LPP sama-sama berarti "menurut sistem itu aset ini ada di gudang CGA"; Data Fisik = kenyataan di gudang
// (hasil SO / Surat Jalan / edit manual). Fungsi di sini murni (bisa diuji); data dikumpulkan di
// src/server/modules/reports/rekon3.ts.
import type { FisikStatus } from "./fisik";

export type Tingkat = "tindakan" | "cek" | "sesuai";

export const KATEGORI3 = {
  // ── perlu tindakan administrasi ──
  hilang_tercatat:   { label: "Hilang, masih tercatat",         tingkat: "tindakan", aksi: "Proses berita acara kehilangan / penghapusan aset di Oracle & WT." },
  keluar_belum_dua:  { label: "Sudah keluar, belum mutasi Oracle & WT", tingkat: "tindakan", aksi: "Mutasi Oracle dan buat SJ / mutasi Web Tracking." },
  keluar_belum_oracle: { label: "Sudah keluar, belum mutasi Oracle", tingkat: "tindakan", aksi: "Mutasi Oracle (WT sudah keluar)." },
  keluar_belum_wt:   { label: "Sudah keluar, belum mutasi WT",  tingkat: "tindakan", aksi: "Mutasi Web Tracking (Oracle sudah keluar)." },
  ada_wt_keluar:     { label: "Ada di gudang, WT sudah keluar", tingkat: "tindakan", aksi: "Koreksi Web Tracking — barang masih di gudang & tercatat di Oracle." },
  ada_oracle_keluar: { label: "Ada di gudang, Oracle sudah keluar", tingkat: "tindakan", aksi: "Koreksi / mutasi masuk Oracle — barang masih di gudang & tercatat di WT." },
  ada_tak_tercatat:  { label: "Ada di gudang, tidak tercatat Oracle & WT", tingkat: "tindakan", aksi: "Proses mutasi masuk Oracle & WT (atau cek AT Lebih)." },
  // ── perlu dicek ──
  beda_gudang:       { label: "Gudang DAT ≠ LPP",               tingkat: "cek", aksi: "Samakan gudang di Oracle / WT dengan lokasi sebenarnya." },
  belum_dicek:       { label: "Belum dicek fisik",              tingkat: "cek", aksi: "Masukkan ke Stock Opname berikutnya." },
  masuk_menunggu:    { label: "Masuk, menunggu DAT",            tingkat: "cek", aksi: "Tunggu / proses mutasi masuk Oracle; status fisik sudah tersimpan." },
  dipinjam:          { label: "Dipinjam",                       tingkat: "cek", aksi: "Pastikan barang kembali / tetap terlacak peminjamnya." },
  dipinjam_tak_tercatat: { label: "Dipinjam, tidak tercatat Oracle & WT", tingkat: "cek", aksi: "Cek apakah aset ini memang milik CGA." },
  // ── sesuai ──
  sesuai:            { label: "Sesuai",                         tingkat: "sesuai", aksi: "" },
  sesuai_rusak:      { label: "Sesuai — Rusak / Service",       tingkat: "sesuai", aksi: "Tercatat & ada di gudang; tindak lanjuti perbaikan / pemusnahan." },
  sudah_keluar:      { label: "Sudah keluar (selesai)",         tingkat: "sesuai", aksi: "" },
} as const satisfies Record<string, { label: string; tingkat: Tingkat; aksi: string }>;
export type Kategori3 = keyof typeof KATEGORI3;
export const URUTAN_KATEGORI = Object.keys(KATEGORI3) as Kategori3[];

export interface Masukan3 {
  /** gudang menurut DAT / LPP (CGA1..3 atau teks toko), null = tidak ada */
  dat: string | null;
  lpp: string | null;
  /** Data Fisik; null = belum dicek */
  fisik: FisikStatus | null;
  /** SJ ber-AT terakhir untuk kode ini adalah Penerimaan (masuk) */
  masukTerakhir?: boolean;
}

const ADA = new Set<FisikStatus>(["baik", "rusak", "service"]);

/** Kesimpulan satu kode aset. Urutan aturan = prioritas (yang paling butuh tindakan dulu). */
export function klasifikasi3({ dat, lpp, fisik, masukTerakhir }: Masukan3): Kategori3 {
  const inDat = dat !== null, inLpp = lpp !== null;
  if (fisik === "hilang") return inDat || inLpp ? "hilang_tercatat" : "sudah_keluar";
  if (fisik === "mutasi") {
    if (inDat && inLpp) return "keluar_belum_dua";
    if (inDat) return "keluar_belum_oracle";
    if (inLpp) return "keluar_belum_wt";
    return "sudah_keluar";
  }
  if (fisik === "dipinjam") return inDat || inLpp ? "dipinjam" : "dipinjam_tak_tercatat";
  if (fisik === null) {
    if (inDat && inLpp && dat !== lpp) return "beda_gudang";
    return inDat || inLpp ? "belum_dicek" : "sudah_keluar";
  }
  // fisik ada di gudang (Baik / Rusak / Service)
  if (!inDat && !inLpp) return masukTerakhir ? "masuk_menunggu" : "ada_tak_tercatat";
  if (inDat && !inLpp) return "ada_wt_keluar";
  if (!inDat && inLpp) return masukTerakhir ? "masuk_menunggu" : "ada_oracle_keluar";
  if (dat !== lpp) return "beda_gudang";
  return ADA.has(fisik) && fisik !== "baik" ? "sesuai_rusak" : "sesuai";
}
