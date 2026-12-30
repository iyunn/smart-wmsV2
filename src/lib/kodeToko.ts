/**
 * Kode toko Indomaret (keterangan user 30 Des): selalu 4 karakter, huruf depan "F" = toko franchise, "T" = toko reguler
 * (milik Indomaret). Dipakai pembaca keterangan SJ (saran tujuan WT) & jawaban Gform SO Aktiva AS.
 */
export type JenisToko = "F" | "T";

export const POLA_KODE_TOKO = /^[FT][A-Z0-9]{3}$/;

/** Kata 4 huruf berawalan F/T yang lazim di teks tetapi bukan kode toko. */
const BUKAN_KODE_TOKO = new Set(["TOKO", "TIGA", "TAHU", "TUTUP", "FOTO", "TIDA", "TEST", "TANG", "TAPI", "TIAP"]);

/** "trq2" → "TRQ2" bila berpola kode toko (F/T + 3 huruf/angka), selain itu null. */
export function kodeToko(v: string | null | undefined): string | null {
  const k = (v ?? "").trim().toUpperCase();
  return POLA_KODE_TOKO.test(k) && !BUKAN_KODE_TOKO.has(k) ? k : null;
}

export const jenisToko = (kode: string): JenisToko | null =>
  POLA_KODE_TOKO.test(kode) ? (kode[0] as JenisToko) : null;
