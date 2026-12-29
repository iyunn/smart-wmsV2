/**
 * Pencarian teks bebas untuk daftar di layar (Antrian SJ WT, Meja Mutasi — catatan user 30 Des).
 * Cocok bila SALAH SATU nilai MENGANDUNG teks yang dicari ("FOLLO" → "FOLLOW UP SARANA POS RUSAK 2026"),
 * tanpa beda huruf besar/kecil, spasi ganda / baris baru dianggap satu spasi, aksen diabaikan.
 */
export function normCari(v: unknown): string {
  return String(v ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Nilai boleh string / angka / null / array (diratakan). Kueri kosong → selalu cocok. */
export function cocokCari(q: string, nilai: unknown[]): boolean {
  const k = normCari(q);
  if (!k) return true;
  const cek = (v: unknown): boolean => Array.isArray(v) ? v.some(cek) : v != null && v !== "" && normCari(v).includes(k);
  return nilai.some(cek);
}
